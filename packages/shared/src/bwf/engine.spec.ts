import {
  applyScorePoint,
  applyUndo,
  computeServingTeam,
  createInitialBwfState,
  isMatchNearEnd,
  isMatchPoint,
  type BwfMatchState,
  type ScorePointRecord,
} from "./engine";

function playToScore(state: BwfMatchState, target1: number, target2: number): BwfMatchState {
  let next = state;
  const startSet = next.currentSet;
  let active = next.sets.find((s) => s.setNumber === next.currentSet)!;
  let t1 = active.team1Score;
  let t2 = active.team2Score;
  while (t1 < target1 || t2 < target2) {
    if (t1 < target1) {
      next = applyScorePoint(next, 1);
      t1++;
    }
    if (next.status !== "LIVE") break;
    if (t2 < target2) {
      next = applyScorePoint(next, 2);
      t2++;
    }
    if (next.status !== "LIVE" || next.currentSet !== startSet) break;
    active = next.sets.find((s) => s.setNumber === next.currentSet)!;
    t1 = active.team1Score;
    t2 = active.team2Score;
  }
  return next;
}

function buildState(format: BwfMatchState["format"], target1 = 0, target2 = 0): BwfMatchState {
  let state = createInitialBwfState(format);
  state = playToScore(state, target1, target2);
  return state;
}

describe("BWF Scoring Engine", () => {
  it("wins SINGLE_SET_21 at 21-19 and transitions to PENDING_CONFIRM", () => {
    let state = createInitialBwfState("SINGLE_SET_21");
    for (let i = 0; i < 19; i++) {
      state = applyScorePoint(state, 1);
      state = applyScorePoint(state, 2);
    }
    state = applyScorePoint(state, 1); // 20-19
    expect(state.status).toBe("LIVE");
    state = applyScorePoint(state, 1); // 21-19
    expect(state.status).toBe("PENDING_CONFIRM");
    expect(state.winningTeam).toBe(1);
    expect(state.sets[0]).toEqual({
      setNumber: 1,
      team1Score: 21,
      team2Score: 19,
      winner: 1,
    });
  });

  it("enforces deuce win-by-two and 30-point cap in SINGLE_SET_21", () => {
    let state = createInitialBwfState("SINGLE_SET_21");
    for (let i = 0; i < 29; i++) {
      state = applyScorePoint(state, 1);
      state = applyScorePoint(state, 2);
    }
    expect(state.status).toBe("LIVE");
    state = applyScorePoint(state, 2); // 29-30
    expect(state.status).toBe("PENDING_CONFIRM");
    expect(state.winningTeam).toBe(2);
  });

  it("handles BWF_BEST_OF_3 set transitions and cross-set undo", () => {
    const events: ScorePointRecord[] = [];
    let state = createInitialBwfState("BWF_BEST_OF_3");

    for (let i = 1; i <= 21; i++) {
      state = applyScorePoint(state, 1);
      const cur = state.sets.find((s) => s.setNumber === 1)!;
      events.push({
        sequence: i,
        setNumber: 1,
        scoringTeam: 1,
        team1Score: cur.team1Score,
        team2Score: cur.team2Score,
        isUndo: false,
      });
    }

    // Set 1 won, now in Set 2
    expect(state.status).toBe("LIVE");
    expect(state.currentSet).toBe(2);
    expect(state.sets).toHaveLength(2);

    // Cross-set undo: reverts back to Set 1 at 20-0
    const reverted = applyUndo("BWF_BEST_OF_3", events);
    expect(reverted.status).toBe("LIVE");
    expect(reverted.currentSet).toBe(1);
    expect(reverted.sets).toHaveLength(1);
    expect(reverted.sets[0]).toEqual({
      setNumber: 1,
      team1Score: 20,
      team2Score: 0,
      winner: null,
    });
  });

  it("detects exact match point for SINGLE_SET_21 across deuce and cap", () => {
    expect(isMatchPoint(buildState("SINGLE_SET_21", 18, 0))).toBe(false);
    expect(isMatchPoint(buildState("SINGLE_SET_21", 20, 19))).toBe(true);
    expect(isMatchPoint(buildState("SINGLE_SET_21", 20, 20))).toBe(false);
    expect(isMatchPoint(buildState("SINGLE_SET_21", 21, 20))).toBe(true);
    expect(isMatchPoint(buildState("SINGLE_SET_21", 29, 29))).toBe(true);
  });

  it("detects near-end threshold for SINGLE_SET_21, SINGLE_SET_30 and BWF_BEST_OF_3", () => {
    expect(isMatchNearEnd(buildState("SINGLE_SET_21", 17, 0))).toBe(false);
    expect(isMatchNearEnd(buildState("SINGLE_SET_21", 18, 0))).toBe(true);
    expect(isMatchNearEnd(buildState("SINGLE_SET_21", 20, 20))).toBe(true);

    expect(isMatchNearEnd(buildState("SINGLE_SET_30", 26, 0))).toBe(false);
    expect(isMatchNearEnd(buildState("SINGLE_SET_30", 27, 0))).toBe(true);
    expect(isMatchNearEnd(buildState("SINGLE_SET_30", 29, 28))).toBe(true);

    const set1 = buildState("BWF_BEST_OF_3", 20, 10);
    expect(isMatchNearEnd(set1)).toBe(false);

    let set2Clinch = buildState("BWF_BEST_OF_3", 21, 10);
    expect(set2Clinch.currentSet).toBe(2);
    set2Clinch = playToScore(set2Clinch, 18, 0);
    expect(isMatchNearEnd(set2Clinch)).toBe(true);

    let set2OtherTeamNotClinching = buildState("BWF_BEST_OF_3", 21, 10);
    set2OtherTeamNotClinching = playToScore(set2OtherTeamNotClinching, 0, 18);
    expect(isMatchNearEnd(set2OtherTeamNotClinching)).toBe(false);
  });

  it("derives serving side from the last active rally and handles undos", () => {
    const event = (sequence: number, scoringTeam: 1 | 2, isUndo = false): ScorePointRecord => ({
      sequence,
      setNumber: 1,
      scoringTeam,
      team1Score: 0,
      team2Score: 0,
      isUndo,
    });

    expect(computeServingTeam([])).toBeNull();
    expect(computeServingTeam([event(1, 1), event(2, 2)])).toBe(2);
    expect(computeServingTeam([event(1, 1), event(2, 2), event(3, 1, true)])).toBe(1);
    expect(computeServingTeam([event(1, 1), event(2, 1, true)])).toBeNull();
  });
});
