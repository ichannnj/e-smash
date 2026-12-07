import { BWF_RULES, WS_EVENTS } from "@esmash/shared";

describe("mobile workspace integration", () => {
  it("resolves shared BWF rules and WebSocket event contracts", () => {
    expect(BWF_RULES.SINGLE_SET_21.targetPoints).toBe(21);
    expect(WS_EVENTS.CLIENT.MATCH_SCORE_POINT).toBe("match:score_point");
  });
});
