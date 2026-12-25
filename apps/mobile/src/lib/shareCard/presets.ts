import { DARK_THEME_COLORS, LIGHT_THEME_COLORS } from "../themePalettes";
import type { ShareCardPreset, ShareCardPresetId, ShareCardSafeZone } from "./types";

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1920;

/**
 * Instagram / Facebook Stories safe zones on a 1080x1920 (9:16) canvas:
 * - Top >= 14% (269px) -> 280px (14.58%)
 * - Side >= 6% (65px)  -> 72px  (6.67%)
 * - Bottom >= 20% (384px) -> 400px (20.83%)
 */
export const SHARE_CARD_SAFE_ZONE: ShareCardSafeZone = {
  top: 280,
  right: 72,
  bottom: 400,
  left: 72,
};

export interface SafeContentBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export function getSafeContentBounds(): SafeContentBounds {
  const x = SHARE_CARD_SAFE_ZONE.left;
  const y = SHARE_CARD_SAFE_ZONE.top;
  const width = SHARE_CARD_WIDTH - SHARE_CARD_SAFE_ZONE.left - SHARE_CARD_SAFE_ZONE.right;
  const height = SHARE_CARD_HEIGHT - SHARE_CARD_SAFE_ZONE.top - SHARE_CARD_SAFE_ZONE.bottom;
  return {
    x,
    y,
    width,
    height,
    right: x + width,
    bottom: y + height,
  };
}

export const SHARE_CARD_PRESETS: readonly ShareCardPreset[] = [
  {
    id: "dark-poster",
    label: "Dark Court Poster",
    shortLabel: "Dark Court",
    isTransparent: false,
    colors: {
      canvasBg: DARK_THEME_COLORS.bg,
      cardBg: DARK_THEME_COLORS.surface,
      cardBorder: DARK_THEME_COLORS.borderGreen,
      ink: DARK_THEME_COLORS.ink,
      muted: DARK_THEME_COLORS.muted,
      subtle: DARK_THEME_COLORS.subtle,
      primary: DARK_THEME_COLORS.primary,
      accent: DARK_THEME_COLORS.accent,
      badgeBg: DARK_THEME_COLORS.surfaceAccent,
      badgeText: DARK_THEME_COLORS.accent,
      courtLine: "rgba(16, 185, 129, 0.16)",
      qrBg: "#FFFFFF",
      qrFg: DARK_THEME_COLORS.bg,
    },
  },
  {
    id: "light-poster",
    label: "Light Chalk Poster",
    shortLabel: "Light Chalk",
    isTransparent: false,
    colors: {
      canvasBg: LIGHT_THEME_COLORS.bg,
      cardBg: LIGHT_THEME_COLORS.surface,
      cardBorder: LIGHT_THEME_COLORS.border,
      ink: LIGHT_THEME_COLORS.ink,
      muted: LIGHT_THEME_COLORS.muted,
      subtle: LIGHT_THEME_COLORS.subtle,
      primary: LIGHT_THEME_COLORS.primary,
      accent: LIGHT_THEME_COLORS.accent,
      badgeBg: LIGHT_THEME_COLORS.surfaceAccent,
      badgeText: LIGHT_THEME_COLORS.accent,
      courtLine: "rgba(4, 120, 87, 0.12)",
      qrBg: "#FFFFFF",
      qrFg: LIGHT_THEME_COLORS.ink,
    },
  },
  {
    id: "sticker-light",
    label: "Transparent Story Sticker — Light Ink",
    shortLabel: "Sticker Light",
    isTransparent: true,
    colors: {
      canvasBg: "transparent",
      cardBg: "rgba(8, 14, 18, 0.72)",
      cardBorder: "rgba(244, 250, 247, 0.28)",
      ink: DARK_THEME_COLORS.ink,
      muted: "#D6E5DF",
      subtle: "#B4CBC4",
      primary: DARK_THEME_COLORS.primary,
      accent: DARK_THEME_COLORS.accent,
      badgeBg: "rgba(163, 230, 53, 0.2)",
      badgeText: DARK_THEME_COLORS.accent,
      courtLine: "rgba(244, 250, 247, 0.18)",
      qrBg: "#FFFFFF",
      qrFg: DARK_THEME_COLORS.bg,
    },
  },
  {
    id: "sticker-dark",
    label: "Transparent Story Sticker — Dark Ink",
    shortLabel: "Sticker Dark",
    isTransparent: true,
    colors: {
      canvasBg: "transparent",
      cardBg: "rgba(244, 248, 246, 0.88)",
      cardBorder: "rgba(11, 29, 23, 0.22)",
      ink: LIGHT_THEME_COLORS.ink,
      muted: LIGHT_THEME_COLORS.muted,
      subtle: LIGHT_THEME_COLORS.subtle,
      primary: LIGHT_THEME_COLORS.primary,
      accent: LIGHT_THEME_COLORS.accent,
      badgeBg: LIGHT_THEME_COLORS.surfaceAccent,
      badgeText: LIGHT_THEME_COLORS.accent,
      courtLine: "rgba(11, 29, 23, 0.14)",
      qrBg: "#FFFFFF",
      qrFg: LIGHT_THEME_COLORS.ink,
    },
  },
] as const;

export function getShareCardPreset(id: ShareCardPresetId): ShareCardPreset {
  return SHARE_CARD_PRESETS.find((preset) => preset.id === id) ?? SHARE_CARD_PRESETS[0]!;
}
