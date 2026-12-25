import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Queue, Worker, type ConnectionOptions } from "bullmq";
import type { PushAlertPayload } from "./push-alerts";

export interface PushSendJobData {
  kind: "send";
  userId: string;
  alert: PushAlertPayload;
}

export interface PushReceiptCheck {
  ticketId: string;
  token: string;
}

export interface PushReceiptsJobData {
  kind: "receipts";
  checks: PushReceiptCheck[];
  attempt?: number;
}

export type PushNotificationJobData = PushSendJobData | PushReceiptsJobData;

export interface SendPushJobInput {
  userId: string;
  alert: PushAlertPayload;
}

const PUSH_NOTIFICATIONS_QUEUE = "push-notifications";
const RECEIPT_CHECK_DELAY_MS = 15_000;
const MAX_RECEIPT_ATTEMPTS = 3;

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

/** BullMQ send/receipt worker for Expo remote push notifications. */
@Injectable()
export class PushNotificationsQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushNotificationsQueue.name);
  private readonly queue: Queue<PushNotificationJobData>;
  private worker: Worker<PushNotificationJobData> | null = null;
  private handler: ((job: PushNotificationJobData) => Promise<void>) | null = null;

  constructor() {
    this.queue = new Queue<PushNotificationJobData>(PUSH_NOTIFICATIONS_QUEUE, {
      connection: parseRedisConnection(),
    });
    this.queue.on("error", (error) => {
      this.logger.warn(`Push notification queue error: ${error.message}`);
    });
  }

  registerHandler(handler: (job: PushNotificationJobData) => Promise<void>): void {
    this.handler = handler;
  }

  onModuleInit(): void {
    this.worker = new Worker<PushNotificationJobData>(
      PUSH_NOTIFICATIONS_QUEUE,
      async (job) => {
        if (this.handler) {
          await this.handler(job.data);
        }
      },
      { connection: parseRedisConnection(), concurrency: 5 },
    );
    this.worker.on("error", (error) => {
      this.logger.warn(`Push notification worker error: ${error.message}`);
    });
  }

  async enqueueSend(input: SendPushJobInput): Promise<void> {
    await this.queue.add(
      "push-send",
      { kind: "send", userId: input.userId, alert: input.alert },
      {
        attempts: 3,
        backoff: { type: "exponential", delay: 2_000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  async scheduleReceiptCheck(
    checks: PushReceiptCheck[],
    attempt = 0,
    delayMs = RECEIPT_CHECK_DELAY_MS,
  ): Promise<void> {
    if (checks.length === 0) return;
    await this.queue.add(
      "push-receipts",
      { kind: "receipts", checks, attempt },
      {
        delay: delayMs,
        attempts: 2,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  getMaxReceiptAttempts(): number {
    return MAX_RECEIPT_ATTEMPTS;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
    await this.queue.close();
  }
}
