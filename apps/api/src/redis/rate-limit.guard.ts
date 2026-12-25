import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyReply, FastifyRequest } from "fastify";
import { RedisService } from "./redis.service";

export const RATE_LIMIT_KEY = "rate_limit_options";

export interface RateLimitOptions {
  keyPrefix: string;
  limit: number;
  windowSeconds: number;
}

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

const RATE_LIMIT_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local pttl = redis.call("PTTL", KEYS[1])
return {current, pttl}
`;

@Injectable()
export class RedisRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) return true;

    const req = context
      .switchToHttp()
      .getRequest<FastifyRequest & { authUser?: { supabaseAuthId?: string } }>();
    const res = context.switchToHttp().getResponse<FastifyReply>();

    const forwarded = req.headers["x-forwarded-for"];
    const clientIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim() ||
      req.ip ||
      "unknown";
    const actor = req.authUser?.supabaseAuthId ?? "anon";
    const key = `ratelimit:${options.keyPrefix}:${actor}:${clientIp}`;

    const [current, pttl] = (await this.redis
      .getClient()
      .eval(RATE_LIMIT_LUA, 1, key, String(options.windowSeconds * 1000))) as [number, number];

    if (current > options.limit) {
      const retryAfter = Math.max(
        1,
        Math.ceil((pttl > 0 ? pttl : options.windowSeconds * 1000) / 1000),
      );
      res.header("Retry-After", String(retryAfter));
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Too many requests. Please try again in ${retryAfter}s.`,
          retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
