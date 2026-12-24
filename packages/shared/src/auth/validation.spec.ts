import {
  AVATAR_PRESETS,
  canonicalizeDisplayName,
  canonicalizeUsername,
  validateAvatarUrl,
  validatePassword,
} from "./validation";

describe("validatePassword", () => {
  it("accepts 12+ character passwords including spaces and Unicode", () => {
    expect(validatePassword("correct horse battery staple")).toEqual({ valid: true });
    expect(validatePassword("badminton 🏸 12")).toEqual({ valid: true });
  });

  it("rejects passwords shorter than 12 characters", () => {
    expect(validatePassword("short123456").valid).toBe(false);
  });

  it("enforces the 72 UTF-8 byte ceiling for multi-byte characters", () => {
    // 18 emojis * 4 bytes = 72 bytes (valid)
    const exact72 = "🏸".repeat(18);
    expect(validatePassword(exact72)).toEqual({ valid: true });

    // 19 emojis * 4 bytes = 76 bytes (invalid)
    const over72 = "🏸".repeat(19);
    expect(validatePassword(over72).valid).toBe(false);
  });
});

describe("canonicalizeUsername", () => {
  it("lowercases, trims, and strips leading @", () => {
    expect(canonicalizeUsername("  @Lee_Chong_Wei99  ")).toEqual({
      ok: true,
      value: "lee_chong_wei99",
    });
  });

  it("rejects reserved usernames", () => {
    expect(canonicalizeUsername("Admin").ok).toBe(false);
    expect(canonicalizeUsername("@support").ok).toBe(false);
    expect(canonicalizeUsername("deleted").ok).toBe(false);
  });

  it("rejects invalid characters or lengths", () => {
    expect(canonicalizeUsername("ab").ok).toBe(false);
    expect(canonicalizeUsername("a".repeat(25)).ok).toBe(false);
    expect(canonicalizeUsername("bad-name!").ok).toBe(false);
  });
});

describe("canonicalizeDisplayName", () => {
  it("collapses whitespace and strips control characters", () => {
    expect(canonicalizeDisplayName("  Viktor\x00   Axelsen \n ")).toEqual({
      ok: true,
      value: "Viktor Axelsen",
    });
  });

  it("rejects empty or over-40-char display names", () => {
    expect(canonicalizeDisplayName("   ").ok).toBe(false);
    expect(canonicalizeDisplayName("A".repeat(41)).ok).toBe(false);
  });
});

describe("validateAvatarUrl", () => {
  it("allows null, empty, curated presets, and HTTPS URLs", () => {
    expect(validateAvatarUrl(null)).toEqual({ ok: true, value: null });
    expect(validateAvatarUrl("  ")).toEqual({ ok: true, value: null });
    expect(validateAvatarUrl(AVATAR_PRESETS[0])).toEqual({ ok: true, value: AVATAR_PRESETS[0] });
    expect(validateAvatarUrl("https://example.com/avatar.png")).toEqual({
      ok: true,
      value: "https://example.com/avatar.png",
    });
  });

  it("rejects http:// or invalid URLs", () => {
    expect(validateAvatarUrl("http://example.com/avatar.png").ok).toBe(false);
    expect(validateAvatarUrl("not-a-url").ok).toBe(false);
  });
});
