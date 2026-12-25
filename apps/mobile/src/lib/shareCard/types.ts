export type ShareCardPresetId = "dark-poster" | "light-poster" | "sticker-light" | "sticker-dark";

export type LeaderboardShareKind = "weekly" | "session" | "club";

export type ShareCardTemplate = "leaderboard" | "match-victory" | "rivalry" | "club-recap";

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
  roomCode?: string | null;
  playerName?: string | null;
  rank?: number | null;
  rating?: number | null;
  subtitle?: string | null;
  isGuest?: boolean;
}

export interface LeaderboardShareViewModel {
  template: "leaderboard";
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
  footerTagline: string;
}

export interface MatchVictorySetScore {
  setNumber: number;
  team1Score: number;
  team2Score: number;
}

export interface MatchVictoryShareInput {
  matchId: string;
  courtLabel?: string | null;
  winningTeam?: number | null;
  sets: MatchVictorySetScore[];
  ratingAfter?: number | null;
  ratingDelta?: number | null;
  playerName?: string | null;
}

export interface MatchVictorySetDisplay {
  setLabel: string;
  scoreLabel: string;
  team1Score: number;
  team2Score: number;
}

export interface MatchVictoryShareViewModel {
  template: "match-victory";
  contextTitle: string;
  contextBadge: string;
  courtLabel: string;
  winnerLabel: string;
  formatLabel: string;
  sets: MatchVictorySetDisplay[];
  scoreSummary: string;
  ratingBadge: string | null;
  playerName: string | null;
  qrUrl: string;
  filename: string;
  shareMessage: string;
  footerTagline: string;
}

export interface RivalryShareInput {
  opponentName?: string | null;
  playerName?: string | null;
  wins: number;
  losses: number;
  matchType: string;
  contextTitle?: string | null;
}

export type RivalryStatusTone = "leading" | "tied" | "trailing";

export interface RivalryShareViewModel {
  template: "rivalry";
  contextTitle: string;
  contextBadge: string;
  opponentName: string;
  playerName: string;
  wins: number;
  losses: number;
  recordLabel: string;
  matchTypeLabel: string;
  leadDelta: number;
  statusTone: RivalryStatusTone;
  leadBadge: string;
  winRate: number;
  winRateLabel: string;
  qrUrl: string;
  filename: string;
  shareMessage: string;
  footerTagline: string;
}

export interface ClubRecapShareWinner {
  name: string;
  record: string;
  isGuest: boolean;
}

export interface ClubRecapShareMover {
  name: string;
  deltaLabel: string;
  ratingAfter: number;
}

export interface ClubRecapShareUpset {
  summary: string;
  gapLabel: string;
}

export interface ClubRecapShareViewModel {
  template: "club-recap";
  contextTitle: string;
  contextBadge: string;
  clubName: string;
  roomName: string;
  matchCountLabel: string;
  participantCountLabel: string;
  topWinners: ClubRecapShareWinner[];
  ratingMovers: ClubRecapShareMover[];
  notableUpsets: ClubRecapShareUpset[];
  qrUrl: string;
  filename: string;
  shareMessage: string;
  footerTagline: string;
}

export type ShareCardViewModel =
  | LeaderboardShareViewModel
  | MatchVictoryShareViewModel
  | RivalryShareViewModel
  | ClubRecapShareViewModel;
