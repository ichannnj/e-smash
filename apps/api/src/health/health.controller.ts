import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";

@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get("live")
  live(): { status: "ok"; timestamp: string } {
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
    };
  }

  @Get("ready")
  async ready(): Promise<{ status: "ready"; postgres: "up"; redis: "up" }> {
    try {
      await Promise.all([this.prisma.ping(), this.redis.ping()]);
      return {
        status: "ready",
        postgres: "up",
        redis: "up",
      };
    } catch {
      throw new ServiceUnavailableException({
        status: "degraded",
        message: "Database or Redis readiness check failed",
      });
    }
  }
}
