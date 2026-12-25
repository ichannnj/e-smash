export type ShareCardPresetId = "dark-poster" | "light-poster" | "sticker-light" | "sticker-dark";

export type LeaderboardShareKind = "weekly" | "session" | "club";

export interface ShareCardPresetColors {
  canvasBg: string;
  cardBg: string;
  cardBorder: string;
  ink: string;
  muted: string;
  subtle: string;
  primary: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  courtLine: string;
  qrBg: string;
  qrFg: string;
}

export interface ShareCardPreset {
  id: ShareCardPresetId;
  label: string;
  shortLabel: string;
  isTransparent: boolean;
  colors: ShareCardPresetColors;
}

export interface ShareCardSafeZone {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface LeaderboardShareInput {
  kind: LeaderboardShareKind;
  contextTitle: string;
  playerName?: string | null;
  rank?: number | null;
  rating?: number | null;
  subtitle?: string | null;
  isGuest?: boolean;
}

export interface LeaderboardShareViewModel {
  kind: LeaderboardShareKind;
  contextTitle: string;
  contextBadge: string;
  playerName: string;
  rank: number | null;
  rankLabel: string;
  isRanked: boolean;
  isGuest: boolean;
  guestBadge: string | null;
  rating: number;
  ratingLabel: string;
  recordSummary: string;
  qrUrl: string;
  filename: string;
  shareMessage: string;
}
