export type SkillTier = "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "PRO";
export type RoomVisibility = "PUBLIC" | "PRIVATE";
export type RoomStatus = "OPEN" | "ACTIVE" | "ENDED";
export type ParticipantRole = "HOST_QM" | "CO_QM" | "PLAYER";
export type ParticipantQueueStatus = "WAITING" | "ON_DECK" | "PLAYING" | "PAUSED" | "LEFT";
export type MatchFormat = "SINGLE_SET_21" | "SINGLE_SET_30" | "BWF_BEST_OF_3";
export type MatchType = "SINGLES" | "DOUBLES";
export type MatchStatus =
  "UP_NEXT" | "COURT_CALL" | "LIVE" | "PENDING_CONFIRM" | "COMPLETED" | "CANCELLED";

export interface UserSummary {
  id: string;
  username?: string;
  displayName: string;
  avatarUrl: string | null;
  singlesRating: number;
  doublesRating: number;
}

export interface UserProfile extends UserSummary {
  supabaseAuthId: string;
  username: string;
  email?: string;
  skillTier: SkillTier;
  singlesRd: number;
  doublesRd: number;
}

export interface UpdateProfileInput {
  displayName?: string;
  username?: string;
  avatarUrl?: string | null;
}

export type PushPlatform = "IOS" | "ANDROID";

export interface RegisterPushTokenInput {
  token: string;
  platform: PushPlatform;
}

export interface UnregisterPushTokenInput {
  token: string;
}

export interface DevicePushTokenView {
  id: string;
  userId: string;
  token: string;
  platform: PushPlatform;
  updatedAt: string;
}

export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  venueName: string | null;
  visibility: RoomVisibility;
  isRanked: boolean;
  defaultFormat: MatchFormat;
  preferredType: MatchType;
  requireCourtCheckIn: boolean;
  status: RoomStatus;
  _count?: {
    courts: number;
    participants: number;
  };
}

export interface UpdateRoomInput {
  name?: string;
  venueName?: string | null;
  visibility?: RoomVisibility;
  defaultFormat?: MatchFormat;
  preferredType?: MatchType;
  allowMixedModes?: boolean;
  requireCourtCheckIn?: boolean;
}

export interface MatchPlayerView {
  id: string;
  matchId: string;
  userId: string | null;
  participantId: string;
  team: number;
  ratingBefore: number;
  ratingAfter: number | null;
  ratingDelta: number | null;
  lockedInAt: string | null;
  user?: UserSummary | null;
}

export interface MatchSetScore {
  setNumber: number;
  team1Score: number;
  team2Score: number;
}

export interface MatchView {
  id: string;
  roomId: string;
  courtId: string | null;
  matchType: MatchType;
  format: MatchFormat;
  status: MatchStatus;
  isQmOverridden: boolean;
  umpireUserId: string | null;
  winningTeam: number | null;
  setsJson: MatchSetScore[];
  currentSet: number;
  confirmDeadline: string | null;
  callDeadline: string | null;
  callAttempt: number;
  nearEndAlertSentAt?: string | null;
  currentSequence?: number;
  isRanked?: boolean;
  /** Rally-possession serving side; absent/null until the first rally. */
  servingTeam?: 1 | 2 | null;
  players: MatchPlayerView[];
}

export interface CourtView {
  id: string;
  roomId: string;
  label: string;
  sortOrder: number;
  currentMatchId: string | null;
  currentMatch?: MatchView | null;
}

export interface RoomParticipantView {
  id: string;
  roomId: string;
  userId: string | null;
  guestName: string | null;
  effectiveRating: number;
  role: ParticipantRole;
  queueStatus: ParticipantQueueStatus;
  gamesPlayed: number;
  sessionWins: number;
  sessionLosses: number;
  queuedSince: string;
  user?: UserSummary | null;
}

export interface RoomSnapshot {
  id: string;
  code: string;
  name: string;
  venueName: string | null;
  visibility: RoomVisibility;
  isRanked: boolean;
  defaultFormat: MatchFormat;
  preferredType: MatchType;
  requireCourtCheckIn: boolean;
  status: RoomStatus;
  hostUserId: string;
  courts: CourtView[];
  participants: RoomParticipantView[];
  matches?: MatchView[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  wins: number;
  user: UserSummary | null;
}

export interface SessionLeaderboardEntry {
  rank: number;
  participantId: string;
  userId: string | null;
  guestName: string | null;
  displayName: string;
  isGuest: boolean;
  wins: number;
  losses: number;
  gamesPlayed: number;
  winRate: number;
  effectiveRating: number;
  queueStatus: ParticipantQueueStatus;
  user: UserSummary | null;
}

export interface GuestClaimSummary {
  matchesBackfilled: number;
  clubMemberId: string | null;
  clubHeadToHeads: number;
  globalHeadToHeads: number;
  weeklyWins: number;
}

export interface GuestClaimResult {
  participant: {
    id: string;
    roomId: string;
    userId: string | null;
    guestName: string | null;
    effectiveRating: number;
    user?: UserSummary | null;
  };
  summary: GuestClaimSummary;
}

export interface ClubActivityEntry {
  id: string;
  type: "SESSION_CREATED" | "SESSION_STARTED" | "SESSION_ENDED";
  roomId: string;
  roomName: string;
  occurredAt: string;
  summary: string;
  metadata: {
    roomStatus?: RoomStatus;
    completedMatches?: number;
    participantCount?: number;
  };
}

export interface ClubRecapWinner {
  participantId: string;
  userId: string | null;
  displayName: string;
  isGuest: boolean;
  wins: number;
  losses: number;
  gamesPlayed: number;
}

export interface ClubRecapRatingMover {
  participantId: string;
  userId: string | null;
  displayName: string;
  isGuest: boolean;
  delta: number;
  ratingAfter: number;
}

export interface ClubRecapUpset {
  matchId: string;
  matchType: MatchType;
  ratingGap: number;
  winnerAvgRating: number;
  loserAvgRating: number;
  winners: string[];
  losers: string[];
  completedAt: string | null;
}

export interface ClubSessionRecap {
  room: {
    id: string;
    name: string;
    code: string;
    status: RoomStatus;
    createdAt: string;
    endedAt: string | null;
    matchCount: number;
    participantCount: number;
  };
  topWinners: ClubRecapWinner[];
  ratingMovers: ClubRecapRatingMover[];
  notableUpsets: ClubRecapUpset[];
  shareText: string;
}

export interface HeadToHeadEntry {
  opponentId: string;
  opponent: UserSummary | null;
  matchType: MatchType;
  wins: number;
  losses: number;
  lastMatchId: string | null;
  lastPlayedAt: string | null;
}

export interface ClubLeaderboardEntry {
  rank: number;
  clubMemberId: string;
  clubId: string;
  userId: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
  status: "ACTIVE" | "LEFT";
  gamesPlayed: number;
  wins: number;
  losses: number;
  clubSinglesRating: number;
  clubDoublesRating: number;
  user: UserSummary | null;
}

export interface ClubHeadToHeadEntry extends HeadToHeadEntry {
  clubId: string;
}
