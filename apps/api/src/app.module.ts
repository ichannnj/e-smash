import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AuthModule } from "./auth/auth.module";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { RoomsModule } from "./rooms/rooms.module";
import { QueueModule } from "./queue/queue.module";
import { MatchesModule } from "./matches/matches.module";
import { StatsModule } from "./stats/stats.module";
import { ClubsModule } from "./clubs/clubs.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    RedisModule,
    HealthModule,
    AuthModule,
    RoomsModule,
    QueueModule,
    MatchesModule,
    StatsModule,
    ClubsModule,
  ],
})
export class AppModule {}
