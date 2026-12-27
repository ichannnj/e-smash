import { Logger } from "@nestjs/common";
import type { INestApplicationContext } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";
import type { Server, ServerOptions } from "socket.io";
import { JOB_WAKE_CHANNEL } from "./job-queue.service";
import { attachRedisCommandDebugger, buildRedisConnectionOptions } from "./redis-connection";

/** Socket.IO adapter backed by Redis Pub/Sub so events fan out across API pods. */
export class RedisIoAdapter extends IoAdapter {
  private readonly redisLogger = new Logger(RedisIoAdapter.name);
  private readonly pubClient: Redis;
  private readonly subClient: Redis;
  private readonly detachPubDebugger: () => void;
  private readonly detachSubDebugger: () => void;
  private onJobWake: (() => void) | null = null;
  private wakeSubscribed = false;

  constructor(app: INestApplicationContext) {
    super(app);
    const options = buildRedisConnectionOptions({ maxRetriesPerRequest: null });
    this.pubClient = new Redis(options);
    this.subClient = new Redis(options);
    this.detachPubDebugger = attachRedisCommandDebugger(this.pubClient, "socketio-pub");
    this.detachSubDebugger = attachRedisCommandDebugger(this.subClient, "socketio-sub");
    this.pubClient.on("error", (error) => {
      this.redisLogger.warn(`Socket.IO Redis pub client error: ${error.message}`);
    });
    this.subClient.on("error", (error) => {
      this.redisLogger.warn(`Socket.IO Redis sub client error: ${error.message}`);
    });
    this.subClient.on("message", (channel) => {
      if (channel === JOB_WAKE_CHANNEL && this.onJobWake) {
        this.onJobWake();
      }
    });
  }

  async connect(): Promise<void> {
    await Promise.all([this.pubClient.ping(), this.subClient.ping()]);
  }

  async subscribeJobWake(onWake: () => void): Promise<void> {
    this.onJobWake = onWake;
    if (this.wakeSubscribed) return;
    await this.subClient.subscribe(JOB_WAKE_CHANNEL);
    this.wakeSubscribed = true;
  }

  async publishJobWake(): Promise<void> {
    await this.pubClient.publish(JOB_WAKE_CHANNEL, "1");
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    server.adapter(createAdapter(this.pubClient, this.subClient));
    return server;
  }

  async onModuleDestroy(): Promise<void> {
    this.detachPubDebugger();
    this.detachSubDebugger();
    await Promise.all([
      this.pubClient.status !== "end" ? this.pubClient.quit().catch(() => undefined) : undefined,
      this.subClient.status !== "end" ? this.subClient.quit().catch(() => undefined) : undefined,
    ]);
  }
}
