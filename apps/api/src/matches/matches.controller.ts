import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentAuthUser } from "../auth/current-user.decorator";
import { SupabaseJwtGuard, type AuthUser } from "../auth/supabase-jwt.guard";
import { ReleaseUmpireDto, ScorePointDto, UndoPointDto } from "./dto/matches.dto";
import { MatchesService } from "./matches.service";

@Controller("matches")
@UseGuards(SupabaseJwtGuard)
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Get(":matchId")
  getMatch(@Param("matchId") matchId: string) {
    return this.matchesService.getMatch(matchId);
  }

  @Post(":matchId/umpire/claim")
  claimUmpire(@Param("matchId") matchId: string, @CurrentAuthUser() user: AuthUser) {
    return this.matchesService.claimUmpire(matchId, user.supabaseAuthId);
  }

  @Post(":matchId/umpire/release")
  releaseUmpire(
    @Param("matchId") matchId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body() dto: ReleaseUmpireDto,
  ) {
    return this.matchesService.releaseUmpire(matchId, user.supabaseAuthId, dto.lockToken);
  }

  @Post(":matchId/score")
  scorePoint(
    @Param("matchId") matchId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body() dto: ScorePointDto,
  ) {
    return this.matchesService.scorePoint(
      matchId,
      user.supabaseAuthId,
      dto.expectedSequence,
      dto.scoringTeam,
    );
  }

  @Post(":matchId/undo")
  undoPoint(
    @Param("matchId") matchId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body() dto: UndoPointDto,
  ) {
    return this.matchesService.undoPoint(matchId, user.supabaseAuthId, dto.expectedSequence);
  }

  @Post(":matchId/confirm")
  confirmResult(@Param("matchId") matchId: string, @CurrentAuthUser() user: AuthUser) {
    return this.matchesService.confirmResult(matchId, user.supabaseAuthId);
  }
}
