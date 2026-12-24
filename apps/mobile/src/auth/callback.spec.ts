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

  it("parses implicit hash sessions", () => {
    const params = parseAuthCallbackUrl(
      "https://e-smash.onrender.com/auth/callback#access_token=access&refresh_token=refresh",
    );
    expect(params).toMatchObject({ accessToken: "access", refreshToken: "refresh" });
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
