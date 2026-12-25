import { hasCallbackPayload, parseAuthCallbackUrl } from "./callback";

describe("parseAuthCallbackUrl", () => {
  it("parses a PKCE code from a web callback", () => {
    const params = parseAuthCallbackUrl("https://e-smash.onrender.com/auth/callback?code=abc123");
    expect(params.code).toBe("abc123");
    expect(hasCallbackPayload(params)).toBe(true);
  });

  it("parses token_hash and type fallbacks", () => {
    const params = parseAuthCallbackUrl("esmash://auth/callback?token_hash=hash-1&type=email");
    expect(params).toMatchObject({ tokenHash: "hash-1", type: "email" });
  });

  it("rejects implicit hash or query access_token callbacks", () => {
    const hashParams = parseAuthCallbackUrl(
      "https://e-smash.onrender.com/auth/callback#access_token=access&refresh_token=refresh",
    );
    expect(hashParams.error).toContain("Implicit token callbacks are not supported");

    const queryParams = parseAuthCallbackUrl(
      "https://e-smash.onrender.com/auth/callback?access_token=access",
    );
    expect(queryParams.error).toContain("Implicit token callbacks are not supported");
  });

  it("surfaces provider errors", () => {
    const params = parseAuthCallbackUrl(
      "https://e-smash.onrender.com/auth/callback?error=access_denied&error_description=Cancelled",
    );
    expect(params.error).toBe("access_denied");
    expect(params.errorDescription).toBe("Cancelled");
  });

  it("rejects malformed callback URLs", () => {
    const params = parseAuthCallbackUrl("not a url");
    expect(params.error).toBe("Invalid authentication callback URL");
  });
});
