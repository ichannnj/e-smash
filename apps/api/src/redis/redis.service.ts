import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";
import { attachRedisCommandDebugger, buildRedisConnectionOptions } from "./redis-connection";

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private readonly detachDebugger: () => void;

  constructor() {
    this.client = new Redis(
      buildRedisConnectionOptions({
        lazyConnect: true,
        maxRetriesPerRequest: 2,
      }),
    );
    this.detachDebugger = attachRedisCommandDebugger(this.client, "core");
    this.client.on("error", (error) => {
      this.logger.warn(`Redis client error: ${error.message}`);
    });
  }

  getClient(): Redis {
    return this.client;
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }

  async onModuleDestroy(): Promise<void> {
    this.detachDebugger();
    if (this.client.status !== "end") {
      await this.client.quit();
    }
  }
}
