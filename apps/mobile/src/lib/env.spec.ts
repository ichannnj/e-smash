import { isDevAuthEnabled } from "./env";

describe("isDevAuthEnabled", () => {
  it("is hidden in production builds by default", () => {
    expect(isDevAuthEnabled({ dev: false, flag: "" })).toBe(false);
    expect(isDevAuthEnabled({ dev: false, flag: "false" })).toBe(false);
  });

  it("is enabled during local development", () => {
    expect(isDevAuthEnabled({ dev: true, flag: "" })).toBe(true);
  });

  it("can be explicitly enabled outside development", () => {
    expect(isDevAuthEnabled({ dev: false, flag: "true" })).toBe(true);
  });
});
