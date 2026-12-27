import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

@Injectable()
export class KeepAliveService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KeepAliveService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const nodeEnv = this.config.get<string>("NODE_ENV");
    const enabled = this.config.get<string>("KEEP_ALIVE_ENABLED");

    if (
      nodeEnv === "test" ||
      enabled === "false" ||
      (nodeEnv !== "production" && enabled !== "true")
    ) {
      return;
    }

    this.timer = setInterval(() => {
      void this.ping();
    }, FIVE_MINUTES_MS);
    this.timer.unref();
    this.logger.log("Keep-alive scheduled every 5 minutes");
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async ping(): Promise<void> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      this.logger.warn(`Database keep-alive failed: ${String(error)}`);
    }

    const railwayDomain = this.config.get<string>("RAILWAY_PUBLIC_DOMAIN");
    const publicUrl =
      this.config.get<string>("PUBLIC_URL") ??
      this.config.get<string>("RENDER_EXTERNAL_URL") ??
      (railwayDomain ? `https://${railwayDomain}` : undefined);

    if (!publicUrl) {
      return;
    }

    try {
      const target = `${publicUrl.replace(/\/$/, "")}/health/live`;
      await fetch(target, { signal: AbortSignal.timeout(5000) });
    } catch (error) {
      this.logger.warn(`HTTP keep-alive failed: ${String(error)}`);
    }
  }
}
