import { ServiceUnavailableException } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";

describe("HealthController", () => {
  it("returns ok on liveness probe", () => {
    const controller = new HealthController({} as PrismaService, {} as RedisService);
    const result = controller.live();
    expect(result.status).toBe("ok");
    expect(typeof result.timestamp).toBe("string");
  });

  it("returns ready when Postgres and Redis respond", async () => {
    const prisma = { ping: jest.fn().mockResolvedValue(true) } as unknown as PrismaService;
    const redis = { ping: jest.fn().mockResolvedValue("PONG") } as unknown as RedisService;
    const controller = new HealthController(prisma, redis);

    await expect(controller.ready()).resolves.toEqual({
      status: "ready",
      postgres: "up",
      redis: "up",
    });
  });

  it("throws ServiceUnavailableException when a dependency fails", async () => {
    const prisma = {
      ping: jest.fn().mockRejectedValue(new Error("db down")),
    } as unknown as PrismaService;
    const redis = { ping: jest.fn().mockResolvedValue("PONG") } as unknown as RedisService;
    const controller = new HealthController(prisma, redis);

    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
