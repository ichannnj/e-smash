import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { AuthUser } from "./supabase-jwt.guard";

export const CurrentAuthUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest<{ authUser: AuthUser }>();
    return request.authUser;
  },
);
