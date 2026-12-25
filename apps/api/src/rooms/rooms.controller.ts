import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ParticipantRole } from "@prisma/client";
import {
  addCourtSchema,
  addGuestSchema,
  createRoomSchema,
  delegateRoleSchema,
  joinRoomSchema,
  matchIdBodySchema,
  updateRoomSchema,
} from "@esmash/shared";
import { CurrentAuthUser } from "../auth/current-user.decorator";
import { SupabaseJwtGuard, type AuthUser } from "../auth/supabase-jwt.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { RateLimit, RedisRateLimitGuard } from "../redis/rate-limit.guard";
import {
  RoomsService,
  type AddCourtInput,
  type AddGuestInput,
  type CreateRoomInput,
  type JoinRoomInput,
  type UpdateRoomInput,
} from "./rooms.service";

@Controller("rooms")
@UseGuards(SupabaseJwtGuard)
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Get()
  listRooms(@CurrentAuthUser() user: AuthUser) {
    return this.roomsService.listRooms(user.supabaseAuthId);
  }

  @Post()
  createRoom(
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(createRoomSchema)) body: CreateRoomInput,
  ) {
    return this.roomsService.createRoom(user.supabaseAuthId, body);
  }

  @Post("join")
  @UseGuards(RedisRateLimitGuard)
  @RateLimit({ keyPrefix: "rooms:join", limit: 10, windowSeconds: 60 })
  joinRoom(
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(joinRoomSchema)) body: JoinRoomInput,
  ) {
    return this.roomsService.joinRoom(user.supabaseAuthId, body);
  }

  @Get(":id")
  getRoomSnapshot(@Param("id") roomId: string, @CurrentAuthUser() user: AuthUser) {
    return this.roomsService.getRoomSnapshot(roomId, user.supabaseAuthId);
  }

  @Post(":id/courts")
  addCourt(
    @Param("id") roomId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(addCourtSchema, true)) body: AddCourtInput,
  ) {
    return this.roomsService.addCourt(roomId, user.supabaseAuthId, body);
  }

  @Post(":id/courts/:courtId/call")
  callMatchToCourt(
    @Param("id") roomId: string,
    @Param("courtId") courtId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(matchIdBodySchema)) body: { matchId: string },
  ) {
    return this.roomsService.callMatchToCourt(roomId, courtId, user.supabaseAuthId, body.matchId);
  }

  @Post(":id/courts/:courtId/launch")
  launchMatchOnCourt(
    @Param("id") roomId: string,
    @Param("courtId") courtId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(matchIdBodySchema)) body: { matchId: string },
  ) {
    return this.roomsService.launchMatchOnCourt(roomId, courtId, user.supabaseAuthId, body.matchId);
  }

  @Patch(":id/participants/:participantId/role")
  delegateRole(
    @Param("id") roomId: string,
    @Param("participantId") participantId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(delegateRoleSchema)) body: { role: ParticipantRole },
  ) {
    return this.roomsService.delegateRole(roomId, user.supabaseAuthId, participantId, body.role);
  }

  @Post(":id/guests")
  addGuest(
    @Param("id") roomId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(addGuestSchema)) body: AddGuestInput,
  ) {
    return this.roomsService.addGuest(roomId, user.supabaseAuthId, body);
  }

  @Get(":id/guests/:participantId/claim-code")
  getGuestClaimCode(
    @Param("id") roomId: string,
    @Param("participantId") participantId: string,
    @CurrentAuthUser() user: AuthUser,
  ) {
    return this.roomsService.getGuestClaimCode(roomId, participantId, user.supabaseAuthId);
  }

  @Post(":id/guests/:participantId/rotate-claim-code")
  rotateGuestClaimCode(
    @Param("id") roomId: string,
    @Param("participantId") participantId: string,
    @CurrentAuthUser() user: AuthUser,
  ) {
    return this.roomsService.rotateGuestClaimCode(roomId, participantId, user.supabaseAuthId);
  }

  @Patch(":id")
  updateRoom(
    @Param("id") roomId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateRoomSchema)) body: UpdateRoomInput,
  ) {
    return this.roomsService.updateRoom(roomId, user.supabaseAuthId, body);
  }

  @Post(":id/end")
  endRoom(@Param("id") roomId: string, @CurrentAuthUser() user: AuthUser) {
    return this.roomsService.endRoom(roomId, user.supabaseAuthId);
  }

  @Post(":id/leave")
  leaveRoom(@Param("id") roomId: string, @CurrentAuthUser() user: AuthUser) {
    return this.roomsService.leaveRoom(roomId, user.supabaseAuthId);
  }
}
