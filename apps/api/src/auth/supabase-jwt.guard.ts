import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac, timingSafeEqual } from "crypto";

export interface AuthUser {
  supabaseAuthId: string;
  email?: string;
}

interface JwtPayload {
  sub?: string;
  email?: string;
  exp?: number;
}

@Injectable()
export class SupabaseJwtGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      authUser?: AuthUser;
    }>();

    const authHeader = request.headers["authorization"];
    const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;
    if (!headerValue?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Missing Bearer token");
    }

    const token = headerValue.slice(7).trim();
    const secret = this.config.get<string>("SUPABASE_JWT_SECRET") ?? "dev-jwt-secret";
    const payload = verifyHs256Jwt(token, secret);

    if (!payload.sub) {
      throw new UnauthorizedException("Token missing subject");
    }

    request.authUser = {
      supabaseAuthId: payload.sub,
      email: payload.email,
    };
    return true;
  }
}

export function verifyHs256Jwt(token: string, secret: string): JwtPayload {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new UnauthorizedException("Malformed JWT");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new UnauthorizedException("Malformed JWT");
  }
  const expectedSig = createHmac("sha256", secret).update(`${headerB64}.${payloadB64}`).digest();

  const actualSig = Buffer.from(signatureB64, "base64url");
  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    throw new UnauthorizedException("Invalid JWT signature");
  }

  let payload: JwtPayload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as JwtPayload;
  } catch {
    throw new UnauthorizedException("Invalid JWT payload");
  }

  if (payload.exp !== undefined && payload.exp * 1000 <= Date.now()) {
    throw new UnauthorizedException("JWT expired");
  }

  return payload;
}
