import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { isThemePreference, type ResolvedTheme, type ThemePreference } from "../lib/themePalettes";

export const THEME_PREFERENCE_STORAGE_KEY = "esmash:theme-preference";

export interface ThemeStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export interface ThemeState {
  preference: ThemePreference;
  hydrated: boolean;
  setPreference: (preference: ThemePreference) => Promise<void>;
  toggleLightDark: (currentResolved: ResolvedTheme) => Promise<void>;
  hydrate: () => Promise<void>;
}

function applyNativeWindColorScheme(preference: ThemePreference): void {
  try {
    // Lazy require avoids loading react-native-css-interop's Appearance-dependent
    // runtime at module-evaluation time in Node/Jest unit tests.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nw = require("nativewind") as {
      colorScheme?: { set?: (value: ThemePreference) => void };
    };
    nw.colorScheme?.set?.(preference);
  } catch {
    // Ignore in headless/test environments without css-interop runtime.
  }
}

export function createThemeStore(
  storage: ThemeStorage = AsyncStorage,
  applyColorScheme: (preference: ThemePreference) => void = applyNativeWindColorScheme,
) {
  applyColorScheme("dark");
  return create<ThemeState>((set, get) => ({
    preference: "dark",
    hydrated: false,

    setPreference: async (preference) => {
      set({ preference });
      applyColorScheme(preference);
      try {
        await storage.setItem(THEME_PREFERENCE_STORAGE_KEY, preference);
      } catch {
        // Keep in-memory preference if storage write fails.
      }
    },

    toggleLightDark: async (currentResolved) => {
      const next: ThemePreference = currentResolved === "dark" ? "light" : "dark";
      await get().setPreference(next);
    },

    hydrate: async () => {
      if (get().hydrated) return;
      try {
        const stored = await storage.getItem(THEME_PREFERENCE_STORAGE_KEY);
        const preference: ThemePreference = isThemePreference(stored) ? stored : "dark";
        applyColorScheme(preference);
        set({ preference, hydrated: true });
      } catch {
        applyColorScheme("dark");
        set({ preference: "dark", hydrated: true });
      }
    },
  }));
}

export const useThemeStore = createThemeStore();
