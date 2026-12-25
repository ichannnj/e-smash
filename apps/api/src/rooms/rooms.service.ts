import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { randomInt } from "crypto";
import {
  ClubMemberStatus,
  ClubRole,
  MatchFormat,
  MatchType,
  ParticipantRole,
  RoomStatus,
  RoomVisibility,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RoomsGateway } from "./rooms.gateway";
import { CourtCallService } from "./court-call.service";
import { RoomCourtService, type AddCourtInput } from "./room-court.service";
import { RoomGuestsService, type AddGuestInput } from "./room-guests.service";
import { RoomMembershipService, type JoinRoomInput } from "./room-membership.service";
import { fetchRoomSnapshot, requireRoomParticipant, requireRoomUser } from "./room-snapshot.helper";

export type { AddCourtInput, AddGuestInput, JoinRoomInput };

const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface CreateRoomInput {
  name: string;
  courtCount?: number;
  venueName?: string;
  visibility?: RoomVisibility;
  isRanked?: boolean;
  defaultFormat?: MatchFormat;
  preferredType?: MatchType;
  allowMixedModes?: boolean;
  requireCourtCheckIn?: boolean;
  clubId?: string;
}

export interface UpdateRoomInput {
  name?: string;
  venueName?: string | null;
  visibility?: RoomVisibility;
  defaultFormat?: MatchFormat;
  preferredType?: MatchType;
  allowMixedModes?: boolean;
  requireCourtCheckIn?: boolean;
}

@Injectable()
export class RoomsService {
  private readonly courtService: RoomCourtService;
  private readonly membershipService: RoomMembershipService;
  private readonly guestsService: RoomGuestsService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: RoomsGateway,
    @Optional() courtService?: RoomCourtService,
    @Optional() membershipService?: RoomMembershipService,
    @Optional() guestsService?: RoomGuestsService,
    @Optional() private readonly courtCallService?: CourtCallService,
  ) {
    this.courtService = courtService ?? new RoomCourtService(prisma, gateway);
    this.membershipService = membershipService ?? new RoomMembershipService(prisma, gateway);
    this.guestsService = guestsService ?? new RoomGuestsService(prisma, gateway);
  }

  async listRooms(supabaseAuthId: string) {
    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    return this.prisma.room.findMany({
      where: {
        status: { in: [RoomStatus.OPEN, RoomStatus.ACTIVE] },
        participants: { some: { userId: user.id } },
      },
      include: {
        _count: { select: { courts: true, participants: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    });
  }

  async createRoom(supabaseAuthId: string, input: CreateRoomInput) {
    const courtCount = input.courtCount ?? 1;
    if (!Number.isInteger(courtCount) || courtCount < 1 || courtCount > 20) {
      throw new BadRequestException("courtCount must be an integer between 1 and 20");
    }

    const user = await requireRoomUser(this.prisma, supabaseAuthId);

    let resolvedVisibility = input.visibility ?? RoomVisibility.PUBLIC;
    let clubRatings: { clubSinglesRating: number; clubDoublesRating: number } | null = null;
    if (input.clubId) {
      const club = await this.prisma.club.findUnique({ where: { id: input.clubId } });
      if (!club) {
        throw new NotFoundException("Club not found");
      }
      const member = await this.prisma.clubMember.findUnique({
        where: { clubId_userId: { clubId: club.id, userId: user.id } },
      });
      if (!member || member.status !== ClubMemberStatus.ACTIVE) {
        throw new ForbiddenException("You must be an active member of this club to host a room");
      }
      if (member.role === ClubRole.MEMBER && !club.allowMembersToHost) {
        throw new ForbiddenException("Only club owners and admins can host rooms in this club");
      }
      if (club.visibility === RoomVisibility.PRIVATE && input.visibility === undefined) {
        resolvedVisibility = RoomVisibility.PRIVATE;
      }
      clubRatings = member;
    }

    const joinCode = await this.generateUniqueJoinCode();
    const courtsData = Array.from({ length: courtCount }, (_, idx) => ({
      label: `Court ${idx + 1}`,
      sortOrder: idx + 1,
    }));

    const preferredType = input.preferredType ?? MatchType.DOUBLES;
    const effectiveRating = clubRatings
      ? preferredType === MatchType.SINGLES
        ? clubRatings.clubSinglesRating
        : clubRatings.clubDoublesRating
      : preferredType === MatchType.SINGLES
        ? user.singlesRating
        : user.doublesRating;

    const room = await this.prisma.room.create({
      data: {
        name: input.name.trim(),
        code: joinCode,
        venueName: input.venueName?.trim(),
        visibility: resolvedVisibility,
        isRanked: input.isRanked ?? true,
        clubId: input.clubId ?? null,
        defaultFormat: input.defaultFormat ?? MatchFormat.SINGLE_SET_21,
        preferredType,
        allowMixedModes: input.allowMixedModes ?? true,
        requireCourtCheckIn: input.requireCourtCheckIn ?? true,
        hostUserId: user.id,
        courts: { create: courtsData },
        participants: {
          create: {
            userId: user.id,
            role: ParticipantRole.HOST_QM,
            effectiveRating,
          },
        },
      },
    });

    return this.getRoomSnapshot(room.id);
  }

  getRoomSnapshot(roomId: string, requesterSupabaseAuthId?: string) {
    return fetchRoomSnapshot(this.prisma, roomId, requesterSupabaseAuthId);
  }

  joinRoom(supabaseAuthId: string, input: JoinRoomInput) {
    return this.membershipService.joinRoom(supabaseAuthId, input);
  }

  launchMatchOnCourt(roomId: string, courtId: string, requesterUserId: string, matchId: string) {
    return this.courtService.launchMatchOnCourt(roomId, courtId, requesterUserId, matchId);
  }

  callMatchToCourt(roomId: string, courtId: string, requesterUserId: string, matchId: string) {
    return this.courtService.callMatchToCourt(roomId, courtId, requesterUserId, matchId);
  }

  lockInForMatch(matchId: string, supabaseAuthId: string) {
    if (!this.courtCallService) throw new NotFoundException("Court Call service unavailable");
    return this.courtCallService.lockInForMatch(matchId, supabaseAuthId);
  }

  extendCourtCall(matchId: string, supabaseAuthId: string) {
    if (!this.courtCallService) throw new NotFoundException("Court Call service unavailable");
    return this.courtCallService.extendCourtCall(matchId, supabaseAuthId);
  }

  cancelCourtCall(matchId: string, supabaseAuthId: string) {
    if (!this.courtCallService) throw new NotFoundException("Court Call service unavailable");
    return this.courtCallService.cancelCourtCall(matchId, supabaseAuthId);
  }

  toggleGuestLockIn(
    matchId: string,
    participantId: string,
    supabaseAuthId: string,
    lockedIn: boolean,
  ) {
    if (!this.courtCallService) throw new NotFoundException("Court Call service unavailable");
    return this.courtCallService.toggleGuestLockIn(
      matchId,
      participantId,
      supabaseAuthId,
      lockedIn,
    );
  }

  addCourt(roomId: string, requesterUserId: string, input: AddCourtInput) {
    return this.courtService.addCourt(roomId, requesterUserId, input);
  }

  delegateRole(
    roomId: string,
    requesterUserId: string,
    targetParticipantId: string,
    role: ParticipantRole,
  ) {
    return this.membershipService.delegateRole(roomId, requesterUserId, targetParticipantId, role);
  }

  leaveRoom(roomId: string, supabaseAuthId: string) {
    return this.membershipService.leaveRoom(roomId, supabaseAuthId);
  }

  addGuest(roomId: string, supabaseAuthId: string, input: AddGuestInput) {
    return this.guestsService.addGuest(roomId, supabaseAuthId, input);
  }

  getGuestClaimCode(roomId: string, participantId: string, supabaseAuthId: string) {
    return this.guestsService.getGuestClaimCode(roomId, participantId, supabaseAuthId);
  }

  rotateGuestClaimCode(roomId: string, participantId: string, supabaseAuthId: string) {
    return this.guestsService.rotateGuestClaimCode(roomId, participantId, supabaseAuthId);
  }

  async updateRoom(roomId: string, requesterUserId: string, input: UpdateRoomInput) {
    const requester = await requireRoomParticipant(this.prisma, roomId, requesterUserId);
    if (requester.role !== ParticipantRole.HOST_QM && requester.role !== ParticipantRole.CO_QM) {
      throw new ForbiddenException("Only HOST_QM or CO_QM can edit room settings");
    }

    await this.prisma.room.update({
      where: { id: roomId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.venueName !== undefined ? { venueName: input.venueName } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(input.defaultFormat !== undefined ? { defaultFormat: input.defaultFormat } : {}),
        ...(input.preferredType !== undefined ? { preferredType: input.preferredType } : {}),
        ...(input.allowMixedModes !== undefined ? { allowMixedModes: input.allowMixedModes } : {}),
        ...(input.requireCourtCheckIn !== undefined
          ? { requireCourtCheckIn: input.requireCourtCheckIn }
          : {}),
      },
    });

    const snapshot = await this.getRoomSnapshot(roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }

  async endRoom(roomId: string, requesterUserId: string) {
    const requester = await requireRoomParticipant(this.prisma, roomId, requesterUserId);
    if (requester.role !== ParticipantRole.HOST_QM) {
      throw new ForbiddenException("Only HOST_QM can end the room");
    }

    await this.prisma.room.update({
      where: { id: roomId },
      data: { status: RoomStatus.ENDED, endedAt: new Date() },
    });

    const snapshot = await this.getRoomSnapshot(roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }

  private async generateUniqueJoinCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      let code = "";
      for (let i = 0; i < 6; i++) {
        code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
      }
      const existing = await this.prisma.room.findUnique({ where: { code } });
      if (!existing) {
        return code;
      }
    }
    throw new Error("Failed to generate unique join code");
  }
}
