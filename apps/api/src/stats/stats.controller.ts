import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { CurrentAuthUser } from "../auth/current-user.decorator";
import { SupabaseJwtGuard, type AuthUser } from "../auth/supabase-jwt.guard";
import { StatsService } from "./stats.service";

@Controller("stats")
@UseGuards(SupabaseJwtGuard)
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get("leaderboards/session/:roomId")
  getSessionLeaderboard(@Param("roomId") roomId: string, @Query("limit") limit?: string) {
    return this.statsService.getSessionLeaderboard(roomId, limit ? Number(limit) : 20);
  }

  @Get("leaderboards/weekly")
  getWeeklyLeaderboard(@Query("limit") limit?: string) {
    return this.statsService.getWeeklyLeaderboard(limit ? Number(limit) : 20);
  }

  @Get("head-to-head")
  getHeadToHead(@CurrentAuthUser() user: AuthUser) {
    return this.statsService.getHeadToHead(user.supabaseAuthId);
  }
}
