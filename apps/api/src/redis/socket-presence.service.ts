import { Injectable } from "@nestjs/common";
import type { Server } from "socket.io";

const DEFAULT_TIMEOUT_MS = 2_000;

/** Tracks live Socket.IO user rooms across the Redis adapter for presence checks. */
@Injectable()
export class SocketPresenceService {
  private server: Server | null = null;

  attach(server: Server | null): void {
    this.server = server;
  }

  async isUserConnected(userId: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<boolean> {
    if (!this.server) return false;
    try {
      const sockets = await withTimeout(this.server.in(`user:${userId}`).fetchSockets(), timeoutMs);
      return sockets.length > 0;
    } catch {
      // Presence lookup failures should prefer delivering a push over dropping it.
      return false;
    }
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Socket presence lookup timed out")), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}
