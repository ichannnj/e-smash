import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SessionLeaderboardService } from "./session-leaderboard.service";
import { StatsController } from "./stats.controller";
import { StatsService } from "./stats.service";

@Module({
  imports: [AuthModule],
  controllers: [StatsController],
  providers: [StatsService, SessionLeaderboardService],
  exports: [StatsService],
})
export class StatsModule {}
