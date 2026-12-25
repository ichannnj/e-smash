import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import {
  benchToggleSchema,
  generateUpNextSchema,
  manualUpNextSchema,
  overrideUpNextSchema,
} from "@esmash/shared";
import { CurrentAuthUser } from "../auth/current-user.decorator";
import type { AuthUser } from "../auth/supabase-jwt.guard";
import { SupabaseJwtGuard } from "../auth/supabase-jwt.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { BenchToggleDto, GenerateUpNextDto, OverrideUpNextDto } from "./dto/queue.dto";
import { QueueService } from "./queue.service";

@UseGuards(SupabaseJwtGuard)
@Controller("rooms/:roomId/queue")
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get()
  getQueueState(@Param("roomId") roomId: string, @CurrentAuthUser() user: AuthUser) {
    return this.queueService.getQueueState(roomId, user.supabaseAuthId);
  }

  @Patch("bench/:userId")
  toggleBench(
    @Param("roomId") roomId: string,
    @Param("userId") targetUserId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(benchToggleSchema)) dto: BenchToggleDto,
  ) {
    return this.queueService.toggleBench(roomId, targetUserId, user.supabaseAuthId, dto.status);
  }

  @Post("generate")
  generateUpNext(
    @Param("roomId") roomId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(generateUpNextSchema, true)) dto: GenerateUpNextDto,
  ) {
    return this.queueService.generateUpNext(roomId, user.supabaseAuthId, dto.matchType);
  }

  @Post("manual")
  manualUpNext(
    @Param("roomId") roomId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(manualUpNextSchema))
    body: {
      matchType: "SINGLES" | "DOUBLES";
      team1ParticipantIds: string[];
      team2ParticipantIds: string[];
    },
  ) {
    return this.queueService.manualUpNext(roomId, user.supabaseAuthId, body);
  }

  @Patch("up-next/:matchId")
  overrideUpNext(
    @Param("roomId") roomId: string,
    @Param("matchId") matchId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(overrideUpNextSchema)) dto: OverrideUpNextDto,
  ) {
    return this.queueService.overrideUpNext(roomId, matchId, user.supabaseAuthId, dto);
  }

  @Delete("up-next/:matchId")
  cancelUpNext(
    @Param("roomId") roomId: string,
    @Param("matchId") matchId: string,
    @CurrentAuthUser() user: AuthUser,
  ) {
    return this.queueService.cancelUpNext(roomId, matchId, user.supabaseAuthId);
  }
}
