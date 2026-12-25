import { BWF_RULES, type MatchFormatKey } from "./constants";

export interface SetScore {
  setNumber: number;
  team1Score: number;
  team2Score: number;
  winner: 1 | 2 | null;
}

export interface BwfMatchState {
  format: MatchFormatKey;
  status: "UP_NEXT" | "COURT_CALL" | "LIVE" | "PENDING_CONFIRM" | "COMPLETED" | "CANCELLED";
  currentSet: number;
  sets: SetScore[];
  winningTeam: 1 | 2 | null;
}

export interface ScorePointRecord {
  sequence: number;
  setNumber: number;
  scoringTeam: 1 | 2;
  team1Score: number;
  team2Score: number;
  isUndo: boolean;
}

function isSetWon(scoreA: number, scoreB: number, format: MatchFormatKey): boolean {
  const rule = BWF_RULES[format];
  if (scoreA >= rule.capPoints) {
    return true;
  }
  if (scoreA >= rule.targetPoints) {
    return rule.winByTwo ? scoreA - scoreB >= 2 : true;
  }
  return false;
}

export function createInitialBwfState(
  format: MatchFormatKey,
  status: BwfMatchState["status"] = "LIVE",
): BwfMatchState {
  return {
    format,
    status,
    currentSet: 1,
    sets: [{ setNumber: 1, team1Score: 0, team2Score: 0, winner: null }],
    winningTeam: null,
  };
}

export function applyScorePoint(state: BwfMatchState, scoringTeam: 1 | 2): BwfMatchState {
  if (state.status !== "LIVE") {
    throw new Error(`Cannot score point when match status is ${state.status}`);
  }

  const sets = state.sets.map((s) => ({ ...s }));
  let current = sets.find((s) => s.setNumber === state.currentSet);
  if (!current) {
    current = {
      setNumber: state.currentSet,
      team1Score: 0,
      team2Score: 0,
      winner: null,
    };
    sets.push(current);
  }

  if (scoringTeam === 1) {
    current.team1Score += 1;
  } else {
    current.team2Score += 1;
  }

  const team1Won = isSetWon(current.team1Score, current.team2Score, state.format);
  const team2Won = isSetWon(current.team2Score, current.team1Score, state.format);

  if (team1Won || team2Won) {
    current.winner = team1Won ? 1 : 2;
    const rule = BWF_RULES[state.format];
    const team1Sets = sets.filter((s) => s.winner === 1).length;
    const team2Sets = sets.filter((s) => s.winner === 2).length;

    if (team1Sets >= rule.setsToWin || team2Sets >= rule.setsToWin) {
      return {
        ...state,
        sets,
        status: "PENDING_CONFIRM",
        winningTeam: team1Sets >= rule.setsToWin ? 1 : 2,
      };
    }

    const nextSetNumber = state.currentSet + 1;
    sets.push({
      setNumber: nextSetNumber,
      team1Score: 0,
      team2Score: 0,
      winner: null,
    });
    return {
      ...state,
      sets,
      currentSet: nextSetNumber,
    };
  }

  return {
    ...state,
    sets,
  };
}

function activeStack(events: ScorePointRecord[]): ScorePointRecord[] {
  const stack: ScorePointRecord[] = [];
  for (const ev of events) {
    if (ev.isUndo) {
      stack.pop();
    } else {
      stack.push(ev);
    }
  }
  return stack;
}

/**
 * Rally-possession serving side in BWF rules: the side that won the most recent
 * active rally serves next. Returns null before the first rally (or after all
 * rallies are undone) so callers can hide the badge until it is authoritative.
 */
export function computeServingTeam(events: ScorePointRecord[]): 1 | 2 | null {
  const stack = activeStack(events);
  return stack[stack.length - 1]?.scoringTeam ?? null;
}

/**
 * Replays non-undone score events from an initial LIVE state to compute
 * the exact state after undoing the last active point (supporting cross-set undo).
 */
export function replayBwfState(format: MatchFormatKey, events: ScorePointRecord[]): BwfMatchState {
  const stack = activeStack(events);

  let state = createInitialBwfState(format, "LIVE");
  for (const ev of stack) {
    state = applyScorePoint(state, ev.scoringTeam);
  }
  return state;
}

export function applyUndo(format: MatchFormatKey, events: ScorePointRecord[]): BwfMatchState {
  const activeCount = events.reduce((acc, ev) => (ev.isUndo ? Math.max(0, acc - 1) : acc + 1), 0);
  if (activeCount === 0) {
    throw new Error("No score events to undo");
  }

  return replayBwfState(format, [
    ...events,
    {
      sequence: (events[events.length - 1]?.sequence ?? 0) + 1,
      setNumber: 0,
      scoringTeam: 1,
      team1Score: 0,
      team2Score: 0,
      isUndo: true,
    },
  ]);
}

/**
 * Exact BWF match point: scoring one more rally for either side immediately
 * transitions the match from LIVE to PENDING_CONFIRM.
 */
export function isMatchPoint(state: BwfMatchState): boolean {
  if (state.status !== "LIVE") return false;
  return (
    applyScorePoint(state, 1).status === "PENDING_CONFIRM" ||
    applyScorePoint(state, 2).status === "PENDING_CONFIRM"
  );
}

/**
 * Practical "game about to end" predicate for the clinching set:
 * a team that can win the match in the active set is within `leadThreshold`
 * points of the target, or the match is already at match point.
 */
export function isMatchNearEnd(state: BwfMatchState, leadThreshold = 3): boolean {
  if (state.status !== "LIVE") return false;
  if (isMatchPoint(state)) return true;

  const rule = BWF_RULES[state.format];
  const activeSet = state.sets.find((s) => s.setNumber === state.currentSet);
  if (!activeSet) return false;

  const team1Sets = state.sets.filter(
    (s) => s.winner === 1 && s.setNumber !== state.currentSet,
  ).length;
  const team2Sets = state.sets.filter(
    (s) => s.winner === 2 && s.setNumber !== state.currentSet,
  ).length;
  const threshold = Math.max(0, rule.targetPoints - leadThreshold);

  const team1Clinching = team1Sets === rule.setsToWin - 1;
  const team2Clinching = team2Sets === rule.setsToWin - 1;

  return (
    (team1Clinching && activeSet.team1Score >= threshold) ||
    (team2Clinching && activeSet.team2Score >= threshold)
  );
}
