import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Queue, Worker, type ConnectionOptions } from "bullmq";

export interface CourtCallJobData {
  matchId: string;
  callAttempt: number;
}

const COURT_CALL_QUEUE = "court-call";

export function courtCallJobId(matchId: string, callAttempt: number): string {
  return `court-call-${matchId}-${callAttempt}`;
}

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

/** Versioned BullMQ delayed timers for Court Call readiness windows. */
@Injectable()
export class CourtCallQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CourtCallQueue.name);
  private readonly queue: Queue<CourtCallJobData>;
  private worker: Worker<CourtCallJobData> | null = null;
  private onTimeout: ((matchId: string, callAttempt: number) => Promise<void>) | null = null;

  constructor() {
    this.queue = new Queue<CourtCallJobData>(COURT_CALL_QUEUE, {
      connection: parseRedisConnection(),
    });
    this.queue.on("error", (error) => {
      this.logger.warn(`Court call queue error: ${error.message}`);
    });
  }

  registerHandler(handler: (matchId: string, callAttempt: number) => Promise<void>): void {
    this.onTimeout = handler;
  }

  onModuleInit(): void {
    this.worker = new Worker<CourtCallJobData>(
      COURT_CALL_QUEUE,
      async (job) => {
        if (this.onTimeout) {
          await this.onTimeout(job.data.matchId, job.data.callAttempt);
        }
      },
      { connection: parseRedisConnection() },
    );
    this.worker.on("error", (error) => {
      this.logger.warn(`Court call worker error: ${error.message}`);
    });
  }

  async scheduleCourtCall(matchId: string, callAttempt: number, delayMs = 60_000): Promise<void> {
    const jobId = courtCallJobId(matchId, callAttempt);
    await this.queue.add(
      "court-call-timeout",
      { matchId, callAttempt },
      {
        jobId,
        delay: Math.max(0, delayMs),
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  async cancelCourtCall(matchId: string, callAttempt: number): Promise<void> {
    const jobId = courtCallJobId(matchId, callAttempt);
    try {
      const existing = await this.queue.getJob(jobId);
      if (!existing) return;
      const state = await existing.getState();
      if (state === "active" || state === "completed" || state === "failed") return;
      await existing.remove();
    } catch (error) {
      this.logger.warn(
        `Unable to remove court call job ${jobId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
    await this.queue.close();
  }
}
