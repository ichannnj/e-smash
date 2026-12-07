import { UnauthorizedException } from "@nestjs/common";
import { createHmac } from "crypto";
import { verifyHs256Jwt } from "./supabase-jwt.guard";

function signTestJwt(payload: Record<string, unknown>, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

describe("verifyHs256Jwt", () => {
  const secret = "test-secret";

  it("verifies a valid HS256 JWT", () => {
    const token = signTestJwt({ sub: "supa-123", email: "player@esmash.gg" }, secret);
    const payload = verifyHs256Jwt(token, secret);
    expect(payload.sub).toBe("supa-123");
    expect(payload.email).toBe("player@esmash.gg");
  });

  it("rejects a tampered signature", () => {
    const token = signTestJwt({ sub: "supa-123" }, secret);
    expect(() => verifyHs256Jwt(`${token}x`, secret)).toThrow(UnauthorizedException);
  });

  it("rejects an expired token", () => {
    const token = signTestJwt({ sub: "supa-123", exp: Math.floor(Date.now() / 1000) - 60 }, secret);
    expect(() => verifyHs256Jwt(token, secret)).toThrow(UnauthorizedException);
  });
});
