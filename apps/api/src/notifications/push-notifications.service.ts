import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SocketPresenceService } from "../redis/socket-presence.service";
import { ExpoPushClient } from "./expo-push.client";
import type { PushAlertPayload } from "./push-alerts";
import {
  PushNotificationsQueue,
  type PushNotificationJobData,
  type PushReceiptCheck,
} from "./push-notifications.queue";
import { PushTokensService } from "./push-tokens.service";

const DEVICE_NOT_REGISTERED = "DeviceNotRegistered";

/** Decides who needs an offline push and runs Expo send/receipt jobs. */
@Injectable()
export class PushNotificationsService implements OnModuleInit {
  private readonly logger = new Logger(PushNotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: PushTokensService,
    private readonly presence: SocketPresenceService,
    private readonly queue: PushNotificationsQueue,
    private readonly expoPush: ExpoPushClient,
  ) {}

  onModuleInit(): void {
    this.queue.registerHandler((job) => this.processJob(job));
  }

  async notifyUsersIfOffline(
    userIds: Array<string | null | undefined>,
    alert: PushAlertPayload,
  ): Promise<string[]> {
    const unique = Array.from(new Set(userIds.filter((id): id is string => Boolean(id))));
    if (unique.length === 0) return [];
    const checked = await Promise.all(
      unique.map(async (userId) => ({
        userId,
        offline: !(await this.presence.isUserConnected(userId)),
      })),
    );
    const offline = checked.filter((entry) => entry.offline).map((entry) => entry.userId);
    await Promise.all(
      offline.map(async (userId) => {
        try {
          await this.queue.enqueueSend({ userId, alert });
        } catch (error) {
          this.logger.warn(
            `Unable to enqueue push for user ${userId}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      }),
    );
    return offline;
  }

  async notifyUserIfOffline(
    userId: string | null | undefined,
    alert: PushAlertPayload,
  ): Promise<string[]> {
    return this.notifyUsersIfOffline([userId], alert);
  }

  async processJob(job: PushNotificationJobData): Promise<void> {
    if (job.kind === "receipts") {
      await this.processReceipts(job.checks, job.attempt ?? 0);
      return;
    }
    await this.processSend(job.userId, job.alert);
  }

  private async processSend(userId: string, alert: PushAlertPayload): Promise<void> {
    const tokens = await this.prisma.devicePushToken.findMany({
      where: { userId },
      select: { token: true },
    });
    if (tokens.length === 0) return;

    const tickets = await this.expoPush.send(
      tokens.map(({ token }) => ({
        to: token,
        title: alert.title,
        body: alert.body,
        data: alert.data,
        sound: "default" as const,
        priority: "high" as const,
        channelId: alert.channelId,
        ...(alert.categoryIdentifier ? { categoryIdentifier: alert.categoryIdentifier } : {}),
      })),
    );

    const staleTokens: string[] = [];
    const receiptChecks: PushReceiptCheck[] = [];
    tokens.forEach(({ token }, index) => {
      const ticket = tickets[index];
      if (!ticket) return;
      if (ticket.status === "ok" && ticket.id) {
        receiptChecks.push({ ticketId: ticket.id, token });
        return;
      }
      if (ticket.details?.error === DEVICE_NOT_REGISTERED) {
        staleTokens.push(token);
        return;
      }
      this.logger.warn(
        `Expo push ticket error for user ${userId}: ${ticket.message ?? "unknown error"}`,
      );
    });

    if (staleTokens.length > 0) {
      await this.tokens.pruneTokens(staleTokens);
    }
    if (receiptChecks.length > 0) {
      await this.queue.scheduleReceiptCheck(receiptChecks);
    }
  }

  private async processReceipts(checks: PushReceiptCheck[], attempt: number): Promise<void> {
    const receipts = await this.expoPush.getReceipts(checks.map((check) => check.ticketId));
    const staleTokens: string[] = [];
    const missing: PushReceiptCheck[] = [];

    for (const check of checks) {
      const receipt = receipts[check.ticketId];
      if (!receipt) {
        missing.push(check);
        continue;
      }
      if (receipt.status === "error" && receipt.details?.error === DEVICE_NOT_REGISTERED) {
        staleTokens.push(check.token);
        continue;
      }
      if (receipt.status === "error") {
        this.logger.warn(`Expo receipt error: ${receipt.message ?? "unknown error"}`);
      }
    }

    if (staleTokens.length > 0) {
      await this.tokens.pruneTokens(staleTokens);
    }
    if (missing.length > 0 && attempt < this.queue.getMaxReceiptAttempts()) {
      await this.queue.scheduleReceiptCheck(missing, attempt + 1);
    }
  }
}
