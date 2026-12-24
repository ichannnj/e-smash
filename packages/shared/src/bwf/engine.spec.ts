import { applyScorePoint, applyUndo, createInitialBwfState, type ScorePointRecord } from "./engine";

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
});
