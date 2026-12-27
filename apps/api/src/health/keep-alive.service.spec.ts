import type { ConfigService } from "@nestjs/config";
import type { PrismaService } from "../prisma/prisma.service";
import { KeepAliveService } from "./keep-alive.service";

function makeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe("KeepAliveService", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("does not schedule keep-alive in production when KEEP_ALIVE_ENABLED=false", () => {
    const prisma = { $queryRaw: jest.fn() } as unknown as PrismaService;
    const service = new KeepAliveService(
      prisma,
      makeConfig({ NODE_ENV: "production", KEEP_ALIVE_ENABLED: "false" }),
    );

    service.onModuleInit();
    jest.advanceTimersByTime(10 * 60 * 1000);

    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    service.onModuleDestroy();
  });

  it("schedules keep-alive in production by default", () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
    } as unknown as PrismaService;
    const service = new KeepAliveService(prisma, makeConfig({ NODE_ENV: "production" }));

    service.onModuleInit();
    jest.advanceTimersByTime(5 * 60 * 1000);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    service.onModuleDestroy();
  });
});
