import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { SupabaseTokenVerifier } from "./supabase-token.verifier";

export interface AuthUser {
  supabaseAuthId: string;
  email?: string;
  iat?: number;
}

@Injectable()
export class SupabaseJwtGuard implements CanActivate {
  constructor(private readonly tokenVerifier: SupabaseTokenVerifier) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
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
    if (!token) {
      throw new UnauthorizedException("Missing Bearer token");
    }

    request.authUser = await this.tokenVerifier.verify(token);
    return true;
  }
}
