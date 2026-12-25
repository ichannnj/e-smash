import type { ClubSessionRecap } from "@esmash/shared";
import { ESMASH_SHARE_URL, sanitizeSlug } from "./leaderboardModel";
import type {
  ClubRecapShareViewModel,
  MatchVictoryShareInput,
  MatchVictoryShareViewModel,
  RivalryShareInput,
  RivalryShareViewModel,
  RivalryStatusTone,
} from "./types";

function formatRatingDelta(
  ratingDelta: number | null | undefined,
  ratingAfter: number | null | undefined,
): string | null {
  const hasDelta = typeof ratingDelta === "number" && Number.isFinite(ratingDelta);
  const hasAfter = typeof ratingAfter === "number" && Number.isFinite(ratingAfter);
  if (!hasDelta && !hasAfter) return null;

  if (hasDelta && hasAfter) {
    const delta = Math.round(ratingDelta);
    const sign = delta >= 0 ? "+" : "";
    return `${sign}${delta} ELO → ${Math.round(ratingAfter)}`;
  }
  if (hasDelta) {
    const delta = Math.round(ratingDelta);
    const sign = delta >= 0 ? "+" : "";
    return `${sign}${delta} ELO`;
  }
  return `${Math.round(ratingAfter!)} ELO`;
}

export function buildMatchVictoryShareViewModel(
  input: MatchVictoryShareInput,
): MatchVictoryShareViewModel {
  const courtLabel = (input.courtLabel ?? "").trim() || "Court";
  const winnerLabel =
    input.winningTeam === 1 || input.winningTeam === 2
      ? `Team ${input.winningTeam} Wins`
      : "Match Complete";

  const sortedSets = [...input.sets].sort((a, b) => a.setNumber - b.setNumber);
  const sets = sortedSets.map((s) => ({
    setLabel: `SET ${s.setNumber}`,
    scoreLabel: `${Math.max(0, Math.round(s.team1Score))} – ${Math.max(0, Math.round(s.team2Score))}`,
    team1Score: Math.max(0, Math.round(s.team1Score)),
    team2Score: Math.max(0, Math.round(s.team2Score)),
  }));

  const formatLabel = sets.length > 1 ? "BEST OF 3" : "SINGLE SET";
  const scoreSummary =
    sets.length > 0 ? sets.map((s) => `${s.team1Score}–${s.team2Score}`).join(" · ") : "Final";
  const ratingBadge = formatRatingDelta(input.ratingDelta, input.ratingAfter);
  const playerName = (input.playerName ?? "").trim() || null;

  const courtSlug = sanitizeSlug(courtLabel) || "court";
  const matchSlug = sanitizeSlug(input.matchId) || "match";
  const filename = `esmash-victory-${courtSlug}-${matchSlug}.png`;

  const ratingClause = ratingBadge ? ` (${ratingBadge})` : "";
  const shareMessage = `${winnerLabel} on ${courtLabel}: ${scoreSummary}${ratingClause} — ${ESMASH_SHARE_URL}`;

  return {
    template: "match-victory",
    contextTitle: `${courtLabel} · ${formatLabel}`,
    contextBadge: "MATCH VICTORY",
    courtLabel,
    winnerLabel,
    formatLabel,
    sets,
    scoreSummary,
    ratingBadge,
    playerName,
    qrUrl: ESMASH_SHARE_URL,
    filename,
    shareMessage,
    footerTagline: "COURT VICTORY · ESMASH",
  };
}

export function buildRivalryShareViewModel(input: RivalryShareInput): RivalryShareViewModel {
  const opponentName = (input.opponentName ?? "").trim() || "Opponent";
  const playerName = (input.playerName ?? "").trim() || "You";
  const wins = Math.max(0, Math.floor(Number.isFinite(input.wins) ? input.wins : 0));
  const losses = Math.max(0, Math.floor(Number.isFinite(input.losses) ? input.losses : 0));
  const matchTypeLabel = (input.matchType ?? "").trim().toUpperCase() || "MATCH";

  const leadDelta = wins - losses;
  const statusTone: RivalryStatusTone =
    leadDelta > 0 ? "leading" : leadDelta === 0 ? "tied" : "trailing";
  const leadBadge =
    leadDelta > 0
      ? `YOU LEAD +${leadDelta}`
      : leadDelta === 0
        ? "TIED 0"
        : `TRAILS BY ${Math.abs(leadDelta)}`;

  const total = wins + losses;
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
  const winRateLabel = `${winRate}% WIN RATE`;
  const recordLabel = `${wins}W – ${losses}L`;

  const contextTitle = (input.contextTitle ?? "").trim() || `vs ${opponentName}`;
  const opponentSlug = sanitizeSlug(opponentName) || "opponent";
  const typeSlug = sanitizeSlug(matchTypeLabel) || "match";
  const filename = `esmash-rivalry-${typeSlug}-${opponentSlug}.png`;

  const shareMessage = `${playerName} vs ${opponentName} (${matchTypeLabel}): ${recordLabel} · ${leadBadge} — ${ESMASH_SHARE_URL}`;

  return {
    template: "rivalry",
    contextTitle,
    contextBadge: "H2H RIVALRY",
    opponentName,
    playerName,
    wins,
    losses,
    recordLabel,
    matchTypeLabel,
    leadDelta,
    statusTone,
    leadBadge,
    winRate,
    winRateLabel,
    qrUrl: ESMASH_SHARE_URL,
    filename,
    shareMessage,
    footerTagline: "HEAD-TO-HEAD RIVALRY · ESMASH",
  };
}

export interface ClubRecapShareInput {
  recap: ClubSessionRecap;
  clubName?: string | null;
}

export function buildClubRecapShareViewModel(input: ClubRecapShareInput): ClubRecapShareViewModel {
  const { recap } = input;
  const clubName = (input.clubName ?? "").trim() || "Club Session";
  const roomName = recap.room.name.trim() || "Session";
  const contextTitle = `${clubName} · ${roomName}`;

  const matchCount = Math.max(0, Math.round(recap.room.matchCount));
  const participantCount = Math.max(0, Math.round(recap.room.participantCount));
  const matchCountLabel = `${matchCount} ${matchCount === 1 ? "MATCH" : "MATCHES"}`;
  const participantCountLabel = `${participantCount} ${participantCount === 1 ? "PLAYER" : "PLAYERS"}`;

  const topWinners = recap.topWinners.slice(0, 3).map((w) => ({
    name: w.displayName.trim() || "Player",
    record: `${w.wins}W–${w.losses}L`,
    isGuest: w.isGuest,
  }));

  const ratingMovers = recap.ratingMovers.slice(0, 3).map((m) => {
    const sign = m.delta >= 0 ? "+" : "";
    return {
      name: m.displayName.trim() || "Player",
      deltaLabel: `${sign}${m.delta} → ${m.ratingAfter}`,
      ratingAfter: m.ratingAfter,
    };
  });

  const notableUpsets = recap.notableUpsets.slice(0, 2).map((u) => ({
    summary: `${u.winners.join(" & ")} def. ${u.losers.join(" & ")}`,
    gapLabel: `${u.winnerAvgRating} vs ${u.loserAvgRating}`,
  }));

  const roomSlug = sanitizeSlug(roomName) || "session";
  const filename = `esmash-recap-${roomSlug}.png`;
  const shareMessage =
    recap.shareText.trim() || `${contextTitle} (${matchCountLabel}) — ${ESMASH_SHARE_URL}`;

  return {
    template: "club-recap",
    contextTitle,
    contextBadge: "CLUB RECAP",
    clubName,
    roomName,
    matchCountLabel,
    participantCountLabel,
    topWinners,
    ratingMovers,
    notableUpsets,
    qrUrl: ESMASH_SHARE_URL,
    filename,
    shareMessage,
    footerTagline: "CLUB SESSION RECAP · ESMASH",
  };
}
