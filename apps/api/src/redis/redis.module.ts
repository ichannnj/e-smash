import { Global, Module } from "@nestjs/common";
import { RedisRateLimitGuard } from "./rate-limit.guard";
import { RedisService } from "./redis.service";
import { RedlockService } from "./redlock.service";
import { SocketPresenceService } from "./socket-presence.service";

@Global()
@Module({
  providers: [RedisService, RedlockService, SocketPresenceService, RedisRateLimitGuard],
  exports: [RedisService, RedlockService, SocketPresenceService, RedisRateLimitGuard],
})
export class RedisModule {}
