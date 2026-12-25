const DEFAULT_APP_URL = "https://e-smash.onrender.com";

export const ENV = {
  API_URL: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000",
  APP_URL: process.env.EXPO_PUBLIC_APP_URL ?? DEFAULT_APP_URL,
  SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
  ENABLE_DEV_AUTH: process.env.EXPO_PUBLIC_ENABLE_DEV_AUTH ?? "",
  EAS_PROJECT_ID: process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? "",
} as const;

export const HAS_SUPABASE = Boolean(ENV.SUPABASE_URL && ENV.SUPABASE_ANON_KEY);

declare const __DEV__: boolean | undefined;

export function isDevAuthEnabled(options: { dev?: boolean; flag?: string } = {}): boolean {
  const dev = options.dev ?? (typeof __DEV__ !== "undefined" && __DEV__ === true);
  const flag = options.flag ?? ENV.ENABLE_DEV_AUTH;
  return dev || flag === "true";
}

export function normalizeAppBaseUrl(rawUrl: string = ENV.APP_URL): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  return trimmed || DEFAULT_APP_URL;
}

export function getAppUrl(rawUrl?: string): string {
  return `${normalizeAppBaseUrl(rawUrl)}/`;
}

export function getAppHostLabel(rawUrl?: string): string {
  const base = normalizeAppBaseUrl(rawUrl);
  try {
    return new URL(base).host || "e-smash.onrender.com";
  } catch {
    return base.replace(/^https?:\/\//i, "").split("/")[0] || "e-smash.onrender.com";
  }
}

export function getRoomJoinUrl(code: string, rawUrl?: string): string {
  const normalized = code.trim().toUpperCase();
  return `${getAppUrl(rawUrl)}?join=${encodeURIComponent(normalized)}`;
}

export function getClubJoinUrl(inviteCode: string, rawUrl?: string): string {
  const normalized = inviteCode.trim().toUpperCase();
  return `${getAppUrl(rawUrl)}?club=${encodeURIComponent(normalized)}`;
}
