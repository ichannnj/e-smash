import { getAppUrl, getRoomJoinUrl } from "../env";
import type {
  LeaderboardShareInput,
  LeaderboardShareKind,
  LeaderboardShareViewModel,
} from "./types";

export const ESMASH_SHARE_URL = getAppUrl();

const CONTEXT_BADGE_BY_KIND: Record<LeaderboardShareKind, string> = {
  weekly: "WEEKLY GLOBAL",
  session: "SESSION LIVE",
  club: "CLUB STANDING",
};

export function sanitizeSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export function buildLeaderboardShareViewModel(
  input: LeaderboardShareInput,
): LeaderboardShareViewModel {
  const isGuest = Boolean(input.isGuest);
  const rawName = (input.playerName ?? "").trim();
  const playerName = rawName || (isGuest ? "Guest Player" : "ESmash Player");

  const validRank =
    typeof input.rank === "number" && Number.isFinite(input.rank) && input.rank > 0
      ? Math.floor(input.rank)
      : null;

  const isRanked = validRank !== null;
  const rankLabel = isRanked ? `#${validRank}` : "UNRANKED";

  const rawRating =
    typeof input.rating === "number" && Number.isFinite(input.rating) ? input.rating : 1200;
  const rating = Math.max(0, Math.round(rawRating));
  const ratingLabel = `${rating} ELO`;

  const recordSummary =
    (input.subtitle ?? "").trim() || (isGuest ? "Session Guest" : "ESmash Competitor");
  const contextTitle = input.contextTitle.trim() || "ESmash Leaderboard";
  const contextBadge = CONTEXT_BADGE_BY_KIND[input.kind];
  const guestBadge = isGuest ? "GUEST" : null;

  const nameSlug = sanitizeSlug(playerName) || "player";
  const rankSlug = isRanked ? `rank-${validRank}` : "unranked";
  const filename = `esmash-${input.kind}-${rankSlug}-${nameSlug}.png`;

  const trimmedRoomCode = input.roomCode?.trim();
  const qrUrl =
    input.kind === "session" && trimmedRoomCode
      ? getRoomJoinUrl(trimmedRoomCode)
      : ESMASH_SHARE_URL;
  const rankPhrase = isRanked ? `#${validRank}` : "Unranked";
  const shareMessage = `${playerName} is ${rankPhrase} in ${contextTitle} (${ratingLabel} · ${recordSummary}) — ${qrUrl}`;

  return {
    template: "leaderboard",
    kind: input.kind,
    contextTitle,
    contextBadge,
    playerName,
    rank: validRank,
    rankLabel,
    isRanked,
    isGuest,
    guestBadge,
    rating,
    ratingLabel,
    recordSummary,
    qrUrl,
    filename,
    shareMessage,
    footerTagline: "BADMINTON RANKINGS · ESMASH",
  };
}
