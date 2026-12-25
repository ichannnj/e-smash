import { create } from "zustand";
import type { UserProfile } from "@esmash/shared";
import { ApiError } from "../lib/api";
import type {
  AuthIdentity,
  AuthSessionInfo,
  AuthStatus,
  DevPersonaInput,
  OnboardingInput,
} from "../auth/types";

export interface AuthDeps {
  getSession: () => Promise<AuthSessionInfo | null>;
  subscribeSession: (
    listener: (event: string, session: AuthSessionInfo | null) => void,
  ) => () => void;
  getMe: () => Promise<UserProfile>;
  requestDevToken: (persona: DevPersonaInput) => Promise<{ accessToken: string }>;
  onboard: (input: OnboardingInput) => Promise<UserProfile>;
  supabaseSignOut: () => Promise<void>;
  setAccessToken: (token: string | null) => void;
  clearSession: () => void;
}

export interface AuthStore {
  status: AuthStatus;
  accessToken: string | null;
  user: UserProfile | null;
  identity: AuthIdentity | null;
  error: string | null;
  isLoading: boolean;
  recoveryPending: boolean;
  setRecoveryPending: (pending: boolean) => void;
  initialize: () => Promise<void>;
  retry: () => Promise<void>;
  resolve: () => Promise<void>;
  signInDev: (persona: DevPersonaInput) => Promise<void>;
  onboard: (input: OnboardingInput) => Promise<void>;
  signOut: () => Promise<void>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

export function createAuthStore(deps: AuthDeps) {
  return create<AuthStore>((set, get) => {
    let subscribed = false;
    let hasInitialized = false;
    let initializeInFlight: Promise<void> | null = null;
    let resolveInFlight: Promise<void> | null = null;

    const resetToSignedOut = () => {
      set({
        status: "signedOut",
        accessToken: null,
        user: null,
        identity: null,
        error: null,
        isLoading: false,
      });
    };

    const handleAuthEvent = (event: string, session: AuthSessionInfo | null) => {
      if (event === "SIGNED_OUT") {
        deps.clearSession();
        resetToSignedOut();
        return;
      }
      if (!session || event === "INITIAL_SESSION") return;

      const prevIdentityId = get().identity?.id;
      const nextIdentityId = session.identity.id;
      const identityChanged = Boolean(nextIdentityId && nextIdentityId !== prevIdentityId);

      deps.setAccessToken(session.accessToken);
      set({
        accessToken: session.accessToken,
        identity: session.identity,
        ...(identityChanged ? { user: null } : {}),
      });

      if ((event === "SIGNED_IN" && get().status !== "ready") || identityChanged) {
        void get().resolve();
      }
    };

    const resolveCurrentUser = async (): Promise<void> => {
      if (!get().accessToken) {
        resetToSignedOut();
        return;
      }

      set({ status: "resolving", error: null });
      try {
        const user = await deps.getMe();
        set({ status: "ready", user, error: null });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          set({ status: "needsOnboarding", user: null, error: null });
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          if (get().status !== "signedOut") {
            deps.clearSession();
            resetToSignedOut();
            void deps.supabaseSignOut().catch(() => undefined);
          }
          return;
        }
        set({
          status: "unavailable",
          error: errorMessage(error),
        });
      }
    };

    return {
      status: "initializing",
      accessToken: null,
      user: null,
      identity: null,
      error: null,
      isLoading: false,
      recoveryPending: false,

      setRecoveryPending: (pending: boolean) => {
        set({ recoveryPending: pending });
      },

      initialize: async () => {
        if (hasInitialized) return;
        if (initializeInFlight) return initializeInFlight;

        const run = async () => {
          if (!subscribed) {
            deps.subscribeSession(handleAuthEvent);
            subscribed = true;
          }
          set({ status: "initializing", error: null });

          let session: AuthSessionInfo | null;
          try {
            session = await deps.getSession();
          } catch (error) {
            set({ status: "unavailable", error: errorMessage(error) });
            return;
          }

          if (!session) {
            hasInitialized = true;
            deps.setAccessToken(null);
            resetToSignedOut();
            return;
          }

          hasInitialized = true;
          deps.setAccessToken(session.accessToken);
          set({
            accessToken: session.accessToken,
            identity: session.identity,
            status: "resolving",
          });
          await get().resolve();
        };

        initializeInFlight = run().finally(() => {
          initializeInFlight = null;
        });
        return initializeInFlight;
      },

      retry: async () => {
        if (get().accessToken) {
          await get().resolve();
          return;
        }
        hasInitialized = false;
        await get().initialize();
      },

      resolve: async () => {
        if (resolveInFlight) return resolveInFlight;
        resolveInFlight = resolveCurrentUser().finally(() => {
          resolveInFlight = null;
        });
        return resolveInFlight;
      },

      signInDev: async (persona) => {
        set({ isLoading: true, error: null });
        try {
          const { accessToken } = await deps.requestDevToken(persona);
          deps.setAccessToken(accessToken);
          set({
            accessToken,
            identity: {
              displayName: persona.displayName,
              email: persona.email ?? `${persona.supabaseAuthId}@esmash.local`,
            },
            status: "resolving",
            user: null,
          });
          await get().resolve();
        } catch (error) {
          set({ error: errorMessage(error) });
          throw error;
        } finally {
          set({ isLoading: false });
        }
      },

      onboard: async (input) => {
        set({ isLoading: true, error: null });
        try {
          const user = await deps.onboard(input);
          set({ user, status: "ready", error: null });
        } finally {
          set({ isLoading: false });
        }
      },

      signOut: async () => {
        deps.clearSession();
        resetToSignedOut();
        hasInitialized = true;
        try {
          await deps.supabaseSignOut();
        } catch {
          // local state and cache are already cleared
        }
      },
    };
  });
}
