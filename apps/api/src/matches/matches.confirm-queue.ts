import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Queue, Worker, type ConnectionOptions } from "bullmq";

export interface MatchConfirmJobData {
  matchId: string;
}

const MATCH_CONFIRM_QUEUE = "match-confirm";

function parseRedisConnection(): ConnectionOptions {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    family: 0,
    ...(url.protocol === "rediss:" ? { tls: {} } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
  };
}

@Injectable()
export class MatchesConfirmQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MatchesConfirmQueue.name);
  private readonly queue: Queue<MatchConfirmJobData>;
  private worker: Worker<MatchConfirmJobData> | null = null;
  private onFinalize: ((matchId: string) => Promise<void>) | null = null;

  constructor() {
    this.queue = new Queue<MatchConfirmJobData>(MATCH_CONFIRM_QUEUE, {
      connection: parseRedisConnection(),
    });
    this.queue.on("error", (error) => {
      this.logger.warn(`BullMQ queue error: ${error.message}`);
    });
  }

  registerHandler(handler: (matchId: string) => Promise<void>): void {
    this.onFinalize = handler;
  }

  onModuleInit(): void {
    this.worker = new Worker<MatchConfirmJobData>(
      MATCH_CONFIRM_QUEUE,
      async (job) => {
        if (this.onFinalize) {
          await this.onFinalize(job.data.matchId);
        }
      },
      { connection: parseRedisConnection() },
    );
    this.worker.on("error", (error) => {
      this.logger.warn(`BullMQ worker error: ${error.message}`);
    });
  }

  async scheduleAutoConfirm(matchId: string, delayMs = 60_000): Promise<void> {
    const jobId = `confirm-${matchId}`;
    const existing = await this.queue.getJob(jobId);
    if (existing) {
      await existing.remove();
    }
    await this.queue.add(
      "auto-confirm",
      { matchId },
      {
        jobId,
        delay: delayMs,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  async cancelAutoConfirm(matchId: string): Promise<void> {
    const jobId = `confirm-${matchId}`;
    const existing = await this.queue.getJob(jobId);
    if (existing) {
      await existing.remove();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
    await this.queue.close();
  }
}
