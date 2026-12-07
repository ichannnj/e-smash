import { BWF_RULES, SEED_RATING_BY_TIER } from "./constants";
import { ScorePointPayloadSchema } from "../contracts/events";

describe("@esmash/shared constants and contracts", () => {
  it("defines canonical BWF scoring caps and target points", () => {
    expect(BWF_RULES.SINGLE_SET_21.targetPoints).toBe(21);
    expect(BWF_RULES.SINGLE_SET_21.capPoints).toBe(30);
    expect(BWF_RULES.BWF_BEST_OF_3.setsToWin).toBe(2);
  });

  it("orders initial seed ratings monotonically by tier", () => {
    expect(SEED_RATING_BY_TIER.BEGINNER).toBeLessThan(SEED_RATING_BY_TIER.INTERMEDIATE);
    expect(SEED_RATING_BY_TIER.INTERMEDIATE).toBeLessThan(SEED_RATING_BY_TIER.ADVANCED);
    expect(SEED_RATING_BY_TIER.ADVANCED).toBeLessThan(SEED_RATING_BY_TIER.PRO);
  });

  it("validates ScorePointPayloadSchema with Zod", () => {
    const valid = ScorePointPayloadSchema.safeParse({
      matchId: "11111111-1111-4111-8111-111111111111",
      scoringTeam: 1,
      expectedSequence: 0,
    });
    expect(valid.success).toBe(true);
  });
});
