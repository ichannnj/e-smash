import {
  Injectable,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  type JWTVerifyGetKey,
  type JWTPayload,
} from "jose";

export interface VerifiedSupabaseToken {
  supabaseAuthId: string;
  email?: string;
  iat?: number;
}

const ASYMMETRIC_ALGORITHMS = ["ES256", "RS256"] as const;

/**
 * Verifies Supabase access tokens for both modern asymmetric signing keys
 * (JWKS at SUPABASE_URL) and legacy symmetric projects (SUPABASE_JWT_SECRET).
 */
@Injectable()
export class SupabaseTokenVerifier implements OnModuleInit {
  private readonly nodeEnv: string;
  private readonly supabaseUrl?: string;
  private readonly jwtSecret?: string;
  private jwks?: JWTVerifyGetKey;

  constructor(private readonly config: ConfigService) {
    this.nodeEnv = config.get<string>("NODE_ENV") ?? process.env.NODE_ENV ?? "development";
    this.supabaseUrl = normalizeBaseUrl(config.get<string>("SUPABASE_URL"));
    this.jwtSecret = config.get<string>("SUPABASE_JWT_SECRET")?.trim() || undefined;
  }

  onModuleInit(): void {
    if (this.nodeEnv === "production" && !this.supabaseUrl && !this.jwtSecret) {
      throw new Error(
        "Supabase JWT verification is not configured. Set SUPABASE_URL and/or SUPABASE_JWT_SECRET.",
      );
    }
  }

  async verify(token: string): Promise<VerifiedSupabaseToken> {
    let alg: string | undefined;
    try {
      alg = decodeProtectedHeader(token).alg;
    } catch {
      throw new UnauthorizedException("Malformed JWT");
    }

    let payload: JWTPayload;
    if (alg === "HS256") {
      if (!this.jwtSecret) {
        throw new UnauthorizedException("HS256 JWT verification is not configured");
      }
      payload = await this.verifyWithKey(token, new TextEncoder().encode(this.jwtSecret), [
        "HS256",
      ]);
    } else if ((ASYMMETRIC_ALGORITHMS as readonly string[]).includes(alg ?? "")) {
      if (!this.supabaseUrl) {
        throw new UnauthorizedException("Asymmetric JWT verification is not configured");
      }
      payload = await this.verifyWithJwks(token);
    } else {
      throw new UnauthorizedException("Unsupported JWT algorithm");
    }

    if (!payload.sub) {
      throw new UnauthorizedException("Token missing subject");
    }

    return {
      supabaseAuthId: payload.sub,
      email: typeof payload.email === "string" ? payload.email : undefined,
      iat: typeof payload.iat === "number" ? payload.iat : undefined,
    };
  }

  private async verifyWithKey(
    token: string,
    key: Uint8Array,
    algorithms: string[],
  ): Promise<JWTPayload> {
    try {
      const { payload } = await jwtVerify(token, key, { algorithms });
      return payload;
    } catch {
      throw new UnauthorizedException("Invalid or expired JWT");
    }
  }

  private async verifyWithJwks(token: string): Promise<JWTPayload> {
    try {
      const { payload } = await jwtVerify(token, this.getJwks(), {
        algorithms: [...ASYMMETRIC_ALGORITHMS],
      });
      return payload;
    } catch (error) {
      if (isJwksUnavailable(error)) {
        throw new ServiceUnavailableException("Unable to fetch Supabase signing keys");
      }
      throw new UnauthorizedException("Invalid or expired JWT");
    }
  }

  private getJwks(): JWTVerifyGetKey {
    if (!this.jwks) {
      if (!this.supabaseUrl) {
        throw new UnauthorizedException("Asymmetric JWT verification is not configured");
      }
      this.jwks = createRemoteJWKSet(new URL(`${this.supabaseUrl}/auth/v1/.well-known/jwks.json`));
    }
    return this.jwks;
  }
}

function normalizeBaseUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\/+$/, "");
}

function isJwksUnavailable(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== "string") return false;
  return (
    code === "ERR_JWKS_TIMEOUT" ||
    code === "ERR_JWKS_INVALID" ||
    code === "ERR_JOSE_GENERIC" ||
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    code === "ENOTFOUND" ||
    code === "ETIMEDOUT"
  );
}
