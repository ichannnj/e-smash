import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { RedisService } from "./redis.service";

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

const EXTEND_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("pexpire", KEYS[1], ARGV[2])
else
  return 0
end
`;

@Injectable()
export class RedlockService {
  constructor(private readonly redis: RedisService) {}

  async acquireLock(key: string, ttlMs: number): Promise<string | null> {
    const token = randomUUID();
    const result = await this.redis.getClient().set(key, token, "PX", ttlMs, "NX");
    return result === "OK" ? token : null;
  }

  async releaseLock(key: string, token: string): Promise<boolean> {
    const res = await this.redis.getClient().eval(RELEASE_LOCK_LUA, 1, key, token);
    return Number(res) === 1;
  }

  async extendLock(key: string, token: string, ttlMs: number): Promise<boolean> {
    const res = await this.redis.getClient().eval(EXTEND_LOCK_LUA, 1, key, token, ttlMs);
    return Number(res) === 1;
  }

  /** Force-deletes a lock key (used when match finalizes without a caller lock token). */
  async forceRelease(key: string): Promise<void> {
    await this.redis.getClient().del(key);
  }
}
