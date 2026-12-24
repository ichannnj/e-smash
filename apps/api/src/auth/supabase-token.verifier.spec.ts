import { ConfigService } from "@nestjs/config";
import { ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createHmac } from "crypto";
import { createServer, type Server } from "http";
import { SignJWT, exportJWK, generateKeyPair, type JWK, type KeyLike } from "jose";
import { SupabaseTokenVerifier } from "./supabase-token.verifier";

type Env = Record<string, string | undefined>;

function config(env: Env): ConfigService {
  return { get: (key: string) => env[key] } as unknown as ConfigService;
}

function signHs256(payload: Record<string, unknown>, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

async function signAsymmetric(
  alg: "ES256" | "RS256",
  privateKey: KeyLike,
  kid: string,
  options: { sub?: string; exp?: number } = {},
): Promise<string> {
  const jwt = new SignJWT({ email: "player@esmash.gg" })
    .setProtectedHeader({ alg, kid })
    .setSubject(options.sub ?? "supa-asymmetric")
    .setExpirationTime(options.exp ?? Math.floor(Date.now() / 1000) + 300);
  return jwt.sign(privateKey);
}

describe("SupabaseTokenVerifier", () => {
  const hsSecret = "unit-test-hs-secret";
  let jwksServer: Server;
  let jwksUrl: string;
  let esKey: { publicKey: KeyLike; privateKey: KeyLike };
  let rsKey: { publicKey: KeyLike; privateKey: KeyLike };
  let esJwk: JWK;
  let rsJwk: JWK;
  let failJwks = false;

  beforeAll(async () => {
    esKey = await generateKeyPair("ES256", { extractable: true });
    rsKey = await generateKeyPair("RS256", { extractable: true });
    esJwk = { ...(await exportJWK(esKey.publicKey)), kid: "es-key", alg: "ES256", use: "sig" };
    rsJwk = { ...(await exportJWK(rsKey.publicKey)), kid: "rs-key", alg: "RS256", use: "sig" };

    jwksServer = createServer((req, res) => {
      if (failJwks) {
        res.writeHead(500).end("unavailable");
        return;
      }
      if (req.url === "/auth/v1/.well-known/jwks.json") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ keys: [esJwk, rsJwk] }));
        return;
      }
      res.writeHead(404).end();
    });
    await new Promise<void>((resolve) => jwksServer.listen(0, "127.0.0.1", resolve));
    const address = jwksServer.address();
    if (!address || typeof address === "string") throw new Error("Failed to start JWKS server");
    jwksUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      jwksServer.close((error) => (error ? reject(error) : resolve())),
    );
  });

  beforeEach(() => {
    failJwks = false;
  });

  it("verifies a valid HS256 JWT", async () => {
    const token = signHs256(
      { sub: "supa-123", email: "player@esmash.gg", exp: Math.floor(Date.now() / 1000) + 300 },
      hsSecret,
    );
    const verifier = new SupabaseTokenVerifier(config({ SUPABASE_JWT_SECRET: hsSecret }));
    await expect(verifier.verify(token)).resolves.toEqual({
      supabaseAuthId: "supa-123",
      email: "player@esmash.gg",
    });
  });

  it("rejects tampered, expired, and unsupported-algorithm tokens", async () => {
    const verifier = new SupabaseTokenVerifier(config({ SUPABASE_JWT_SECRET: hsSecret }));
    const valid = signHs256(
      { sub: "supa-123", exp: Math.floor(Date.now() / 1000) + 300 },
      hsSecret,
    );
    const expired = signHs256(
      { sub: "supa-123", exp: Math.floor(Date.now() / 1000) - 60 },
      hsSecret,
    );
    const unsupported = new SignJWT({})
      .setProtectedHeader({ alg: "HS512" })
      .setSubject("supa-123")
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode(hsSecret));

    await expect(verifier.verify(`${valid}x`)).rejects.toThrow(UnauthorizedException);
    await expect(verifier.verify(expired)).rejects.toThrow(UnauthorizedException);
    await expect(verifier.verify(await unsupported)).rejects.toThrow(UnauthorizedException);
  });

  it("verifies ES256 and RS256 tokens against a remote JWKS", async () => {
    const verifier = new SupabaseTokenVerifier(config({ SUPABASE_URL: jwksUrl }));
    const esToken = await signAsymmetric("ES256", esKey.privateKey, "es-key");
    const rsToken = await signAsymmetric("RS256", rsKey.privateKey, "rs-key");

    await expect(verifier.verify(esToken)).resolves.toMatchObject({
      supabaseAuthId: "supa-asymmetric",
    });
    await expect(verifier.verify(rsToken)).resolves.toMatchObject({
      supabaseAuthId: "supa-asymmetric",
    });
  });

  it("rejects an asymmetric token signed by a different key", async () => {
    const verifier = new SupabaseTokenVerifier(config({ SUPABASE_URL: jwksUrl }));
    const otherKey = await generateKeyPair("ES256", { extractable: true });
    const token = await signAsymmetric("ES256", otherKey.privateKey, "es-key");

    await expect(verifier.verify(token)).rejects.toThrow(UnauthorizedException);
  });

  it("returns 503 when the JWKS endpoint is unavailable", async () => {
    failJwks = true;
    const verifier = new SupabaseTokenVerifier(config({ SUPABASE_URL: jwksUrl }));
    const token = await signAsymmetric("ES256", esKey.privateKey, "es-key");

    await expect(verifier.verify(token)).rejects.toThrow(ServiceUnavailableException);
  });

  it("fails fast at startup in production without Supabase configuration", () => {
    const verifier = new SupabaseTokenVerifier(config({ NODE_ENV: "production" }));
    expect(() => verifier.onModuleInit()).toThrow(/Supabase JWT verification is not configured/);
  });

  it("does not fall back to a hardcoded development secret", async () => {
    const verifier = new SupabaseTokenVerifier(config({ NODE_ENV: "development" }));
    const token = signHs256({ sub: "supa-123" }, "dev-jwt-secret");
    await expect(verifier.verify(token)).rejects.toThrow(UnauthorizedException);
  });
});
