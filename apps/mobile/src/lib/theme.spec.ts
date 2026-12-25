import {
  DARK_THEME_COLORS,
  LIGHT_THEME_COLORS,
  getThemeColors,
  isThemePreference,
  resolveThemePreference,
  type CourtThemeColors,
} from "./themePalettes";

function channelLuminance(hex: string, offset: number): number {
  const srgb = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const normalized = hex.replace("#", "");
  return (
    0.2126 * channelLuminance(normalized, 0) +
    0.7152 * channelLuminance(normalized, 2) +
    0.0722 * channelLuminance(normalized, 4)
  );
}

function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function assertThemeContrast(name: string, palette: CourtThemeColors) {
  describe(`${name} WCAG 2.2 AA contrast`, () => {
    const bodyTextPairs: Array<[string, string, string]> = [
      ["ink on bg", palette.ink, palette.bg],
      ["ink on surface", palette.ink, palette.surface],
      ["ink on surfacePressed", palette.ink, palette.surfacePressed],
      ["muted on bg", palette.muted, palette.bg],
      ["muted on surface", palette.muted, palette.surface],
      ["subtle on bg", palette.subtle, palette.bg],
      ["subtle on surface", palette.subtle, palette.surface],
      ["onCta on cta", palette.onCta, palette.cta],
      ["onCta on ctaPressed", palette.onCta, palette.ctaPressed],
      ["onPrimary on primary", palette.onPrimary, palette.primary],
      ["onPrimary on primaryPressed", palette.onPrimary, palette.primaryPressed],
      ["primary on bg", palette.primary, palette.bg],
      ["primary on surface", palette.primary, palette.surface],
      ["primary on surfaceGreen", palette.primary, palette.surfaceGreen],
      ["accent on surface", palette.accent, palette.surface],
      ["accent on surfaceAccent", palette.accent, palette.surfaceAccent],
      ["info on surface", palette.info, palette.surface],
      ["info on surfaceInfo", palette.info, palette.surfaceInfo],
      ["warning on surface", palette.warning, palette.surface],
      ["warning on warningSurface", palette.warning, palette.warningSurface],
      ["danger on surface", palette.danger, palette.surface],
      ["danger on dangerSurface", palette.danger, palette.dangerSurface],
    ];

    it.each(bodyTextPairs)("%s meets >= 4.5:1", (_label, fg, bg) => {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });

    const uiControlPairs: Array<[string, string, string]> = [
      ["cta on bg", palette.cta, palette.bg],
      ["cta on surface", palette.cta, palette.surface],
      ["primary on bg", palette.primary, palette.bg],
      ["primary on surface", palette.primary, palette.surface],
      ["danger on bg", palette.danger, palette.bg],
    ];

    it.each(uiControlPairs)("%s UI control meets >= 3.0:1", (_label, fg, bg) => {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(3.0);
    });

    it("keeps Smash Coral CTA distinct from Court Emerald and Shuttle Volt", () => {
      expect(palette.cta).not.toBe(palette.primary);
      expect(palette.cta).not.toBe(palette.accent);
      expect(palette.primary).not.toBe(palette.accent);
    });
  });
}

assertThemeContrast("Light (Crisp Court Chalk)", LIGHT_THEME_COLORS);
assertThemeContrast("Dark (Deep Court Night)", DARK_THEME_COLORS);

describe("theme resolution helpers", () => {
  it("resolves explicit light and dark preferences regardless of system scheme", () => {
    expect(resolveThemePreference("light", "dark")).toBe("light");
    expect(resolveThemePreference("dark", "light")).toBe("dark");
  });

  it("resolves system preference from OS scheme and defaults null/undefined to dark", () => {
    expect(resolveThemePreference("system", "light")).toBe("light");
    expect(resolveThemePreference("system", "dark")).toBe("dark");
    expect(resolveThemePreference("system", null)).toBe("dark");
    expect(resolveThemePreference("system", undefined)).toBe("dark");
  });

  it("returns matching palette from getThemeColors", () => {
    expect(getThemeColors("light")).toBe(LIGHT_THEME_COLORS);
    expect(getThemeColors("dark")).toBe(DARK_THEME_COLORS);
  });

  it("validates ThemePreference values", () => {
    expect(isThemePreference("system")).toBe(true);
    expect(isThemePreference("light")).toBe(true);
    expect(isThemePreference("dark")).toBe(true);
    expect(isThemePreference("auto")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });
});
