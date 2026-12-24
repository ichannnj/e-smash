import { AppState, Platform } from "react-native";
import * as ExpoLinking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import type { Session } from "@supabase/supabase-js";
import { apiFetch, configureApiAuth } from "../lib/api";
import { getBrowserWindow } from "../lib/browser";
import { queryClient } from "../lib/queryClient";
import { IS_SUPABASE_CONFIGURED, supabase } from "../lib/supabase";
import { disconnectRoomSocket, setRoomSocketToken } from "../sockets/roomSocket";
import type { AuthDeps } from "../stores/createAuthStore";
import { parseAuthCallbackUrl } from "./callback";
import type { AuthIdentity, AuthSessionInfo } from "./types";

let activeToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let authFailureHandler: (() => void) | null = null;
let lastCallback: { key: string; promise: Promise<void> } | null = null;

export function setAuthFailureHandler(handler: (() => void) | null): void {
  authFailureHandler = handler;
}

function requireSupabase() {
  if (!supabase) {
    throw new Error("Supabase Auth is not configured");
  }
  return supabase;
}

function metadataString(metadata: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function identityFromSession(session: Session): AuthIdentity {
  const metadata = (session.user.user_metadata ?? {}) as Record<string, unknown>;
  return {
    email: session.user.email ?? undefined,
    displayName: metadataString(metadata, ["full_name", "name", "display_name"]),
    avatarUrl: metadataString(metadata, ["avatar_url", "picture"]),
  };
}

function mapSession(session: Session): AuthSessionInfo {
  return {
    accessToken: session.access_token,
    identity: identityFromSession(session),
  };
}

export function setAccessToken(token: string | null): void {
  if (activeToken === token) return;
  activeToken = token;
  setRoomSocketToken(token);
}

async function refreshAccessToken(): Promise<string | null> {
  if (!supabase || !activeToken) return null;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data.session) return null;
      setAccessToken(data.session.access_token);
      return data.session.access_token;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function clearSessionSideEffects(): void {
  disconnectRoomSocket();
  setAccessToken(null);
  queryClient.clear();
}

async function supabaseSignOut(): Promise<void> {
  try {
    await supabase?.auth.signOut({ scope: "local" });
  } finally {
    setAccessToken(null);
  }
}

export const sessionDeps: AuthDeps = {
  async getSession() {
    if (!IS_SUPABASE_CONFIGURED || !supabase) return null;
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session ? mapSession(data.session) : null;
  },

  subscribeSession(listener) {
    if (!supabase) return () => undefined;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        setAccessToken(session.access_token);
      } else if (event === "SIGNED_OUT") {
        setAccessToken(null);
      }
      // Supabase warns against awaiting other Supabase calls inside this callback.
      setTimeout(() => listener(event, session ? mapSession(session) : null), 0);
    });
    return () => data.subscription.unsubscribe();
  },

  getMe: () => apiFetch("/auth/me"),
  requestDevToken: (persona) =>
    apiFetch("/auth/dev-token", { method: "POST", body: JSON.stringify(persona) }),
  onboard: (input) => apiFetch("/auth/onboarding", { method: "POST", body: JSON.stringify(input) }),
  supabaseSignOut,
  setAccessToken,
  clearSession: clearSessionSideEffects,
};

configureApiAuth({
  getToken: () => activeToken,
  refreshToken: refreshAccessToken,
  onAuthFailure: () => authFailureHandler?.(),
});

export function getCallbackUrl(): string {
  const browserWindow = Platform.OS === "web" ? getBrowserWindow() : undefined;
  if (browserWindow) {
    return `${browserWindow.location.origin}/auth/callback`;
  }
  return ExpoLinking.createURL("auth/callback");
}

export async function sendMagicLink(email: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: getCallbackUrl() },
  });
  if (error) throw error;
}

export async function verifyEmailOtp(email: string, token: string): Promise<void> {
  const client = requireSupabase();
  const { data, error } = await client.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "email",
  });
  if (error) throw error;
  if (data.session) setAccessToken(data.session.access_token);
}

export async function signInWithGoogle(): Promise<"redirected" | "completed" | "cancelled"> {
  const client = requireSupabase();
  const redirectTo = getCallbackUrl();

  if (Platform.OS === "web") {
    const { error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) throw error;
    return "redirected";
  }

  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Could not start Google sign-in");

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return "cancelled";

  await completeAuthCallback(result.url);
  return "completed";
}

async function exchangeCallback(rawUrl: string): Promise<void> {
  const client = requireSupabase();
  const params = parseAuthCallbackUrl(rawUrl);

  if (params.error) {
    throw new Error(params.errorDescription || params.error);
  }

  if (params.code) {
    const { data, error } = await client.auth.exchangeCodeForSession(params.code);
    if (error) throw error;
    if (data.session) setAccessToken(data.session.access_token);
    return;
  }

  if (params.tokenHash && params.type) {
    const type = params.type as
      "signup" | "invite" | "magiclink" | "recovery" | "email_change" | "email";
    const { data, error } = await client.auth.verifyOtp({
      token_hash: params.tokenHash,
      type,
    });
    if (error) throw error;
    if (data.session) setAccessToken(data.session.access_token);
    return;
  }

  if (params.accessToken && params.refreshToken) {
    const { data, error } = await client.auth.setSession({
      access_token: params.accessToken,
      refresh_token: params.refreshToken,
    });
    if (error) throw error;
    if (data.session) setAccessToken(data.session.access_token);
    return;
  }

  throw new Error("Authentication callback is missing a verification code");
}

export function completeAuthCallback(rawUrl: string): Promise<void> {
  const key = rawUrl;
  if (lastCallback?.key === key) {
    return lastCallback.promise;
  }

  const promise = exchangeCallback(rawUrl);
  lastCallback = { key, promise };
  void promise.catch(() => {
    if (lastCallback?.promise === promise) {
      lastCallback = null;
    }
  });
  return promise;
}

export function attachAppStateAutoRefresh(): () => void {
  const client = supabase;
  if (!client || Platform.OS === "web") return () => undefined;

  if (AppState.currentState === "active") {
    void client.auth.startAutoRefresh();
  }
  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "active") {
      void client.auth.startAutoRefresh();
    } else {
      void client.auth.stopAutoRefresh();
    }
  });

  return () => {
    subscription.remove();
    void client.auth.stopAutoRefresh();
  };
}
