export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export interface CourtThemeColors {
  bg: string;
  surface: string;
  surfacePressed: string;
  surfaceGreen: string;
  surfaceAccent: string;
  surfaceInfo: string;
  border: string;
  borderGreen: string;
  ink: string;
  muted: string;
  subtle: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  accent: string;
  cta: string;
  ctaPressed: string;
  onCta: string;
  info: string;
  warning: string;
  warningSurface: string;
  warningBorder: string;
  danger: string;
  dangerSurface: string;
  dangerBorder: string;
  violet: string;
  gold: string;
  /** Legacy alias kept for unmigrated components during expand phase. */
  white: string;
}

/** Crisp Court Chalk (Light) palette — independently contrast-tuned for WCAG 2.2 AA. */
export const LIGHT_THEME_COLORS: CourtThemeColors = {
  bg: "#F4F8F6",
  surface: "#FFFFFF",
  surfacePressed: "#EAF2EE",
  surfaceGreen: "#ECFDF5",
  surfaceAccent: "#ECFCCB",
  surfaceInfo: "#E0F2FE",
  border: "#D2DFDA",
  borderGreen: "#A7F3D0",
  ink: "#0B1D17",
  muted: "#445E56",
  subtle: "#5D756D",
  primary: "#047857",
  primaryPressed: "#065F46",
  onPrimary: "#FFFFFF",
  accent: "#4D7C0F",
  cta: "#D63B16",
  ctaPressed: "#B83010",
  onCta: "#FFFFFF",
  info: "#0369A1",
  warning: "#B45309",
  warningSurface: "#FFFBEB",
  warningBorder: "#FCD34D",
  danger: "#DC2626",
  dangerSurface: "#FFF5F5",
  dangerBorder: "#FCA5A5",
  violet: "#7C3AED",
  gold: "#B45309",
  white: "#FFFFFF",
};

/** Deep Court Night (Dark) palette — independently contrast-tuned for WCAG 2.2 AA. */
export const DARK_THEME_COLORS: CourtThemeColors = {
  bg: "#080E12",
  surface: "#101A20",
  surfacePressed: "#16242C",
  surfaceGreen: "#0B221B",
  surfaceAccent: "#243B1B",
  surfaceInfo: "#0E2439",
  border: "#1E3038",
  borderGreen: "#164438",
  ink: "#F4FAF7",
  muted: "#95ACA6",
  subtle: "#7E9790",
  primary: "#10B981",
  primaryPressed: "#059669",
  onPrimary: "#04120D",
  accent: "#A3E635",
  cta: "#FF6338",
  ctaPressed: "#E85028",
  onCta: "#140603",
  info: "#38BDF8",
  warning: "#F59E0B",
  warningSurface: "#291F0E",
  warningBorder: "#6B4E16",
  danger: "#F87171",
  dangerSurface: "#2A1219",
  dangerBorder: "#6B2133",
  violet: "#8B5CF6",
  gold: "#EAB308",
  white: "#F4FAF7",
};

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

export function resolveThemePreference(
  preference: ThemePreference,
  systemScheme: "light" | "dark" | null | undefined,
): ResolvedTheme {
  if (preference === "light" || preference === "dark") {
    return preference;
  }
  return systemScheme === "light" ? "light" : "dark";
}

export function getThemeColors(resolved: ResolvedTheme): CourtThemeColors {
  return resolved === "light" ? LIGHT_THEME_COLORS : DARK_THEME_COLORS;
}
