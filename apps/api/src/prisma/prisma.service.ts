import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    await this.$connect();
    await this.ensureHeadToHeadUniqueIndexes();
  }

  private async ensureHeadToHeadUniqueIndexes(): Promise<void> {
    await this.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(7171017)");
      await tx.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS "HeadToHead_global_pair_key" ON "HeadToHead" ("playerAId", "playerBId", "matchType") WHERE "clubId" IS NULL`,
      );
      await tx.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS "HeadToHead_club_pair_key" ON "HeadToHead" ("playerAId", "playerBId", "matchType", "clubId") WHERE "clubId" IS NOT NULL`,
      );
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  async ping(): Promise<boolean> {
    await this.$queryRaw`SELECT 1`;
    return true;
  }
}
