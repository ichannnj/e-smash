import { useMemo } from "react";
import { useColorScheme } from "react-native";
import {
  DARK_THEME_COLORS,
  getThemeColors,
  resolveThemePreference,
  type CourtThemeColors,
  type ResolvedTheme,
} from "./themePalettes";
import { useThemeStore } from "../stores/themeStore";

export {
  DARK_THEME_COLORS,
  LIGHT_THEME_COLORS,
  getThemeColors,
  isThemePreference,
  resolveThemePreference,
  type CourtThemeColors,
  type ResolvedTheme,
  type ThemePreference,
} from "./themePalettes";

/**
 * Legacy static dark palette mirror kept temporarily during the expand phase
 * so unmigrated screens continue compiling green until migrated to `useThemeColors()`.
 */
export const courtColors = DARK_THEME_COLORS;

export interface ReactiveThemeColors extends CourtThemeColors {
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
}

const useSafeSystemColorScheme: () => "light" | "dark" | null | undefined =
  typeof useColorScheme === "function" ? useColorScheme : () => null;

/**
 * Reactive JS-side theme tokens synced with NativeWind's active color scheme
 * and persisted user appearance preference (`system` | `light` | `dark`).
 * Use for imperative native props (StatusBar, RefreshControl, Switch, icons, SVGs, nav chrome).
 */
export function useThemeColors(): ReactiveThemeColors {
  const systemScheme = useSafeSystemColorScheme();
  const preference = useThemeStore((s) => s.preference);

  return useMemo(() => {
    const resolvedTheme = resolveThemePreference(preference, systemScheme);
    return {
      ...getThemeColors(resolvedTheme),
      resolvedTheme,
      isDark: resolvedTheme === "dark",
    };
  }, [preference, systemScheme]);
}
