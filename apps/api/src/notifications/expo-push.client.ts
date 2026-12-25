import { Injectable, Logger } from "@nestjs/common";

const DEFAULT_PUSH_API_BASE = "https://exp.host/--/api/v2/push";
const MAX_SEND_BATCH = 100;
const MAX_RECEIPT_BATCH = 1000;

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string | undefined>;
  sound: "default";
  priority: "high";
  channelId: string;
  categoryIdentifier?: string;
}

export interface ExpoPushTicket {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
}

export interface ExpoPushReceipt {
  status: "ok" | "error";
  message?: string;
  details?: { error?: string };
}

interface ExpoPushResponse<T> {
  data?: T | T[];
  errors?: Array<{ message?: string }>;
}

function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}

/** Thin HTTP client for the Expo Push API (`/push/send` and `/push/getReceipts`). */
@Injectable()
export class ExpoPushClient {
  private readonly logger = new Logger(ExpoPushClient.name);

  async send(messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> {
    const tickets: ExpoPushTicket[] = [];
    for (const batch of chunk(messages, MAX_SEND_BATCH)) {
      const body = await this.post<ExpoPushTicket>(`${this.baseUrl()}/send`, batch);
      const data = Array.isArray(body.data) ? body.data : body.data ? [body.data] : [];
      tickets.push(...data);
    }
    return tickets;
  }

  async getReceipts(ids: string[]): Promise<Record<string, ExpoPushReceipt>> {
    const receipts: Record<string, ExpoPushReceipt> = {};
    for (const batch of chunk(ids, MAX_RECEIPT_BATCH)) {
      const body = await this.post<Record<string, ExpoPushReceipt>>(
        `${this.baseUrl()}/getReceipts`,
        { ids: batch },
      );
      if (body.data && !Array.isArray(body.data)) {
        Object.assign(receipts, body.data);
      }
    }
    return receipts;
  }

  private baseUrl(): string {
    return (process.env.EXPO_PUSH_API_BASE_URL ?? DEFAULT_PUSH_API_BASE).replace(/\/+$/, "");
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
    };
    const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    return headers;
  }

  private async post<T>(url: string, payload: unknown): Promise<ExpoPushResponse<T>> {
    const response = await fetch(url, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Expo Push API request failed (${response.status}): ${detail.slice(0, 200)}`);
    }
    const body = (await response.json()) as ExpoPushResponse<T>;
    if (body.errors?.length) {
      this.logger.warn(`Expo Push API warning: ${body.errors[0]?.message ?? "unknown error"}`);
    }
    return body;
  }
}
