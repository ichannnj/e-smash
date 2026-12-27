import { Logger } from "@nestjs/common";
import type Redis from "ioredis";
import type { RedisOptions } from "ioredis";

export function buildRedisConnectionOptions(overrides: Partial<RedisOptions> = {}): RedisOptions {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    family: 0,
    keepAlive: 30_000,
    enableReadyCheck: false,
    retryStrategy: (times: number) => Math.min(times * 500, 10_000),
    ...(url.protocol === "rediss:" ? { tls: {} } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...overrides,
  };
}

/**
 * Optionally logs per-command Redis counts every 60s when REDIS_DEBUG_COMMANDS=true.
 * Disabled by default so production incurs zero overhead.
 */
export function attachRedisCommandDebugger(client: Redis, label: string): () => void {
  if (process.env.REDIS_DEBUG_COMMANDS !== "true") {
    return () => undefined;
  }

  const logger = new Logger(`RedisDebug:${label}`);
  const counts = new Map<string, number>();
  const originalSendCommand = client.sendCommand.bind(client);

  client.sendCommand = ((
    command: Parameters<Redis["sendCommand"]>[0],
    stream?: Parameters<Redis["sendCommand"]>[1],
  ) => {
    const name = (command?.name ?? "unknown").toUpperCase();
    counts.set(name, (counts.get(name) ?? 0) + 1);
    return originalSendCommand(command, stream);
  }) as Redis["sendCommand"];

  const interval = setInterval(() => {
    if (counts.size === 0) {
      logger.log("0 commands in last 60s");
      return;
    }
    let total = 0;
    const parts: string[] = [];
    for (const [cmd, count] of counts.entries()) {
      total += count;
      parts.push(`${cmd}:${count}`);
    }
    counts.clear();
    logger.log(`${total} commands in last 60s (${parts.join(", ")})`);
  }, 60_000);
  interval.unref();

  return () => {
    clearInterval(interval);
    client.sendCommand = originalSendCommand;
  };
}
