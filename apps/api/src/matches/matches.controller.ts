import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import {
  lockInPlayerSchema,
  releaseUmpireSchema,
  scorePointSchema,
  undoPointSchema,
} from "@esmash/shared";
import { CurrentAuthUser } from "../auth/current-user.decorator";
import { SupabaseJwtGuard, type AuthUser } from "../auth/supabase-jwt.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ReleaseUmpireDto, ScorePointDto, UndoPointDto } from "./dto/matches.dto";
import { MatchesService } from "./matches.service";
import { RoomsService } from "../rooms/rooms.service";

@Controller("matches")
@UseGuards(SupabaseJwtGuard)
export class MatchesController {
  constructor(
    private readonly matchesService: MatchesService,
    private readonly roomsService: RoomsService,
  ) {}

  @Get(":matchId")
  getMatch(@Param("matchId") matchId: string, @CurrentAuthUser() user: AuthUser) {
    return this.matchesService.getMatch(matchId, user.supabaseAuthId);
  }

  @Post(":matchId/umpire/claim")
  claimUmpire(@Param("matchId") matchId: string, @CurrentAuthUser() user: AuthUser) {
    return this.matchesService.claimUmpire(matchId, user.supabaseAuthId);
  }

  @Post(":matchId/umpire/release")
  releaseUmpire(
    @Param("matchId") matchId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(releaseUmpireSchema, true)) dto: ReleaseUmpireDto,
  ) {
    return this.matchesService.releaseUmpire(matchId, user.supabaseAuthId, dto.lockToken);
  }

  @Post(":matchId/score")
  scorePoint(
    @Param("matchId") matchId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(scorePointSchema)) dto: ScorePointDto,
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
    @Body(new ZodValidationPipe(undoPointSchema)) dto: UndoPointDto,
  ) {
    return this.matchesService.undoPoint(matchId, user.supabaseAuthId, dto.expectedSequence);
  }

  @Post(":matchId/confirm")
  confirmResult(@Param("matchId") matchId: string, @CurrentAuthUser() user: AuthUser) {
    return this.matchesService.confirmResult(matchId, user.supabaseAuthId);
  }

  @Post(":matchId/lock-in")
  lockIn(@Param("matchId") matchId: string, @CurrentAuthUser() user: AuthUser) {
    return this.roomsService.lockInForMatch(matchId, user.supabaseAuthId);
  }

  @Post(":matchId/court-call/extend")
  extendCourtCall(@Param("matchId") matchId: string, @CurrentAuthUser() user: AuthUser) {
    return this.roomsService.extendCourtCall(matchId, user.supabaseAuthId);
  }

  @Post(":matchId/court-call/cancel")
  cancelCourtCall(@Param("matchId") matchId: string, @CurrentAuthUser() user: AuthUser) {
    return this.roomsService.cancelCourtCall(matchId, user.supabaseAuthId);
  }

  @Post(":matchId/guest-lock-in")
  toggleGuestLockIn(
    @Param("matchId") matchId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(lockInPlayerSchema))
    body: { participantId: string; lockedIn: boolean },
  ) {
    return this.roomsService.toggleGuestLockIn(
      matchId,
      body.participantId,
      user.supabaseAuthId,
      body.lockedIn,
    );
  }
}
