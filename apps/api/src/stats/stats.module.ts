import { Module } from "@nestjs/common";
import { SessionLeaderboardService } from "./session-leaderboard.service";
import { StatsController } from "./stats.controller";
import { StatsService } from "./stats.service";

@Module({
  controllers: [StatsController],
  providers: [StatsService, SessionLeaderboardService],
  exports: [StatsService],
})
export class StatsModule {}
