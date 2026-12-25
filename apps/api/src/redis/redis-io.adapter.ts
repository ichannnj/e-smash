import { Logger } from "@nestjs/common";
import type { INestApplicationContext } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis, { type RedisOptions } from "ioredis";
import type { Server, ServerOptions } from "socket.io";

export function buildRedisConnectionOptions(): RedisOptions {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    family: 0,
    ...(url.protocol === "rediss:" ? { tls: {} } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    maxRetriesPerRequest: null,
  };
}

/** Socket.IO adapter backed by Redis Pub/Sub so events fan out across API pods. */
export class RedisIoAdapter extends IoAdapter {
  private readonly redisLogger = new Logger(RedisIoAdapter.name);
  private readonly pubClient: Redis;
  private readonly subClient: Redis;

  constructor(app: INestApplicationContext) {
    super(app);
    const options = buildRedisConnectionOptions();
    this.pubClient = new Redis(options);
    this.subClient = new Redis(options);
    this.pubClient.on("error", (error) => {
      this.redisLogger.warn(`Socket.IO Redis pub client error: ${error.message}`);
    });
    this.subClient.on("error", (error) => {
      this.redisLogger.warn(`Socket.IO Redis sub client error: ${error.message}`);
    });
  }

  async connect(): Promise<void> {
    await Promise.all([this.pubClient.ping(), this.subClient.ping()]);
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    server.adapter(createAdapter(this.pubClient, this.subClient));
    return server;
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([
      this.pubClient.status !== "end" ? this.pubClient.quit().catch(() => undefined) : undefined,
      this.subClient.status !== "end" ? this.subClient.quit().catch(() => undefined) : undefined,
    ]);
  }
}
