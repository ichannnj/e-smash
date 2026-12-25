const asyncMap = new Map<string, string>();

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => asyncMap.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      asyncMap.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      asyncMap.delete(key);
    }),
  },
}));

jest.mock("nativewind", () => ({
  colorScheme: {
    set: jest.fn(),
  },
}));

import { THEME_PREFERENCE_STORAGE_KEY, createThemeStore } from "./themeStore";

describe("createThemeStore", () => {
  beforeEach(() => {
    asyncMap.clear();
  });

  it("defaults to system preference before hydration", () => {
    const store = createThemeStore(undefined, jest.fn());
    expect(store.getState().preference).toBe("system");
    expect(store.getState().hydrated).toBe(false);
  });

  it("persists preference changes and updates NativeWind color scheme", async () => {
    const applyColorScheme = jest.fn();
    const store = createThemeStore(undefined, applyColorScheme);

    await store.getState().setPreference("light");
    expect(store.getState().preference).toBe("light");
    expect(asyncMap.get(THEME_PREFERENCE_STORAGE_KEY)).toBe("light");
    expect(applyColorScheme).toHaveBeenLastCalledWith("light");

    await store.getState().setPreference("dark");
    expect(store.getState().preference).toBe("dark");
    expect(asyncMap.get(THEME_PREFERENCE_STORAGE_KEY)).toBe("dark");
    expect(applyColorScheme).toHaveBeenLastCalledWith("dark");
  });

  it("hydrates persisted preference across restarts", async () => {
    asyncMap.set(THEME_PREFERENCE_STORAGE_KEY, "light");
    const applyColorScheme = jest.fn();
    const store = createThemeStore(undefined, applyColorScheme);

    await store.getState().hydrate();
    expect(store.getState().hydrated).toBe(true);
    expect(store.getState().preference).toBe("light");
    expect(applyColorScheme).toHaveBeenCalledWith("light");
  });

  it("falls back to system when stored preference is missing or invalid", async () => {
    asyncMap.set(THEME_PREFERENCE_STORAGE_KEY, "sepia");
    const applyColorScheme = jest.fn();
    const store = createThemeStore(undefined, applyColorScheme);

    await store.getState().hydrate();
    expect(store.getState().hydrated).toBe(true);
    expect(store.getState().preference).toBe("system");
    expect(applyColorScheme).toHaveBeenCalledWith("system");
  });

  it("toggles between light and dark based on current resolved theme", async () => {
    const applyColorScheme = jest.fn();
    const store = createThemeStore(undefined, applyColorScheme);

    await store.getState().toggleLightDark("dark");
    expect(store.getState().preference).toBe("light");

    await store.getState().toggleLightDark("light");
    expect(store.getState().preference).toBe("dark");
  });
});
