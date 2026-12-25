import { Global, Module } from "@nestjs/common";
import { RedisService } from "./redis.service";
import { RedlockService } from "./redlock.service";
import { SocketPresenceService } from "./socket-presence.service";

@Global()
@Module({
  providers: [RedisService, RedlockService, SocketPresenceService],
  exports: [RedisService, RedlockService, SocketPresenceService],
})
export class RedisModule {}
