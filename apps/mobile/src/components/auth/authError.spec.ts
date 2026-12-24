import { mapSupabaseAuthError } from "./authError";

describe("mapSupabaseAuthError", () => {
  it("maps invalid_credentials to neutral copy", () => {
    const mapped = mapSupabaseAuthError({ code: "invalid_credentials", message: "Invalid" });
    expect(mapped.message).toContain("Google");
    expect(mapped.showResendConfirmation).toBeUndefined();
  });

  it("maps email_not_confirmed with resend CTA", () => {
    const mapped = mapSupabaseAuthError({ code: "email_not_confirmed", message: "Unconfirmed" });
    expect(mapped.showResendConfirmation).toBe(true);
  });

  it("maps rate-limit errors to friendly cooldown message", () => {
    const mapped = mapSupabaseAuthError({ code: "over_email_send_rate_limit", message: "429" });
    expect(mapped.message).toContain("Too many requests");
  });
});
