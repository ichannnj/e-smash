import { BWF_RULES } from "@esmash/shared";
import type { MatchSetScore, MatchView } from "@esmash/shared";

export const CONFIRM_URGENT_THRESHOLD_SECONDS = 10;

export function teamDisplayName(match: MatchView | undefined, team: 1 | 2): string {
  if (!match) return `Team ${team}`;
  return (
    match.players
      .filter((player) => player.team === team)
      .map((player) => player.user?.displayName ?? "Guest")
      .join(" & ") || `Team ${team}`
  );
}

export function activeSetScore(match: MatchView | undefined): MatchSetScore {
  return (
    match?.setsJson?.[match.setsJson.length - 1] ?? {
      setNumber: 1,
      team1Score: 0,
      team2Score: 0,
    }
  );
}

export function matchRules(match: MatchView | undefined) {
  return BWF_RULES[match?.format ?? "SINGLE_SET_21"] ?? BWF_RULES.SINGLE_SET_21;
}

export function isConfirmUrgent(secondsLeft: number): boolean {
  return secondsLeft < CONFIRM_URGENT_THRESHOLD_SECONDS;
}
