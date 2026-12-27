import { Injectable } from "@nestjs/common";
import { JobQueueService } from "../redis/job-queue.service";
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

const PUSH_SEND_JOB = "push-send";
const PUSH_RECEIPTS_JOB = "push-receipts";
const RECEIPT_CHECK_DELAY_MS = 15_000;
const MAX_RECEIPT_ATTEMPTS = 3;

/** BullMQ send/receipt jobs for Expo remote push notifications. */
@Injectable()
export class PushNotificationsQueue {
  constructor(private readonly jobQueue: JobQueueService) {}

  registerHandler(handler: (job: PushNotificationJobData) => Promise<void>): void {
    this.jobQueue.registerHandler<PushSendJobData>(PUSH_SEND_JOB, async (job) => {
      await handler(job.data);
    });
    this.jobQueue.registerHandler<PushReceiptsJobData>(PUSH_RECEIPTS_JOB, async (job) => {
      await handler(job.data);
    });
  }

  async enqueueSend(input: SendPushJobInput): Promise<void> {
    await this.jobQueue.enqueue<PushSendJobData>(
      PUSH_SEND_JOB,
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
    await this.jobQueue.enqueue<PushReceiptsJobData>(
      PUSH_RECEIPTS_JOB,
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
}
