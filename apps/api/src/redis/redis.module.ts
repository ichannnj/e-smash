import { Global, Module } from "@nestjs/common";
import { JobQueueService } from "./job-queue.service";
import { RedisRateLimitGuard } from "./rate-limit.guard";
import { RedisService } from "./redis.service";
import { RedlockService } from "./redlock.service";
import { SocketPresenceService } from "./socket-presence.service";

@Global()
@Module({
  providers: [
    RedisService,
    RedlockService,
    SocketPresenceService,
    RedisRateLimitGuard,
    JobQueueService,
  ],
  exports: [
    RedisService,
    RedlockService,
    SocketPresenceService,
    RedisRateLimitGuard,
    JobQueueService,
  ],
})
export class RedisModule {}
