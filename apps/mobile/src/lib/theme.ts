/**
 * JS-side mirror of the `court.*` tokens in tailwind.config.js.
 * Use for imperative props that cannot consume NativeWind class names
 * (ActivityIndicator, RefreshControl, Switch, Modal contentStyle, etc.).
 */
export const courtColors = {
  bg: "#080C16",
  surface: "#0F1623",
  surfacePressed: "#131D2E",
  surfaceGreen: "#0B221B",
  surfaceAccent: "#243B1B",
  surfaceInfo: "#0E2439",
  violet: "#8B5CF6",
  gold: "#EAB308",
  border: "#1E293B",
  borderGreen: "#164438",
  primary: "#10B981",
  primaryPressed: "#059669",
  accent: "#A3E635",
  info: "#38BDF8",
  muted: "#8E9BB0",
  subtle: "#64748B",
  warning: "#F59E0B",
  warningSurface: "#291F0E",
  warningBorder: "#6B4E16",
  danger: "#F87171",
  dangerSurface: "#2A1219",
  dangerBorder: "#6B2133",
  onPrimary: "#04120D",
  white: "#F8FAFC",
} as const;
