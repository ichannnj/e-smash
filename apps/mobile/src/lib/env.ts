export const ENV = {
  API_URL: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000",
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
