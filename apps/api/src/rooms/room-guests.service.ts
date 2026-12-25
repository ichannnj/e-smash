import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ParticipantQueueStatus, ParticipantRole, RoomStatus, SkillTier } from "@prisma/client";
import { randomInt } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { RoomsGateway } from "./rooms.gateway";
import { fetchRoomSnapshot, requireRoomParticipant } from "./room-snapshot.helper";

const CLAIM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const TIER_SEED_RATING: Record<SkillTier, number> = {
  BEGINNER: 1000,
  INTERMEDIATE: 1200,
  ADVANCED: 1450,
  PRO: 1700,
};

export interface AddGuestInput {
  guestName: string;
  skillTier?: SkillTier;
}

@Injectable()
export class RoomGuestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: RoomsGateway,
  ) {}

  async addGuest(roomId: string, supabaseAuthId: string, input: AddGuestInput) {
    const guestName = input.guestName?.trim();
    if (!guestName) {
      throw new BadRequestException("guestName is required");
    }

    const requester = await requireRoomParticipant(this.prisma, roomId, supabaseAuthId);
    if (requester.role !== ParticipantRole.HOST_QM && requester.role !== ParticipantRole.CO_QM) {
      throw new ForbiddenException("Only Queuemasters can add walk-in guests");
    }

    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true, status: true },
    });
    if (!room) {
      throw new NotFoundException("Room not found");
    }
    if (room.status === RoomStatus.ENDED) {
      throw new BadRequestException("Room has ended");
    }

    const skillTier = input.skillTier ?? SkillTier.INTERMEDIATE;
    const claimCode = await this.generateUniqueClaimCode();

    const participant = await this.prisma.roomParticipant.create({
      data: {
        roomId,
        userId: null,
        guestName,
        guestClaimCode: claimCode,
        guestTier: skillTier,
        effectiveRating: TIER_SEED_RATING[skillTier],
        role: ParticipantRole.PLAYER,
        queueStatus: ParticipantQueueStatus.WAITING,
      },
    });

    const snapshot = await fetchRoomSnapshot(this.prisma, roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);

    return {
      claimCode,
      participant: {
        id: participant.id,
        roomId: participant.roomId,
        guestName: participant.guestName,
        guestClaimCode: participant.guestClaimCode,
        guestTier: participant.guestTier,
        effectiveRating: participant.effectiveRating,
        role: participant.role,
        queueStatus: participant.queueStatus,
      },
      snapshot,
    };
  }

  async getGuestClaimCode(roomId: string, participantId: string, supabaseAuthId: string) {
    const guest = await this.requireActiveQmAndGuest(roomId, participantId, supabaseAuthId);
    return {
      participantId: guest.id,
      guestName: guest.guestName,
      guestClaimCode: guest.guestClaimCode,
    };
  }

  async rotateGuestClaimCode(roomId: string, participantId: string, supabaseAuthId: string) {
    await this.requireActiveQmAndGuest(roomId, participantId, supabaseAuthId);
    const claimCode = await this.generateUniqueClaimCode();
    const updated = await this.prisma.roomParticipant.update({
      where: { id: participantId },
      data: { guestClaimCode: claimCode },
    });
    return {
      participantId: updated.id,
      guestName: updated.guestName,
      guestClaimCode: updated.guestClaimCode,
    };
  }

  private async requireActiveQmAndGuest(
    roomId: string,
    participantId: string,
    supabaseAuthId: string,
  ) {
    const requester = await requireRoomParticipant(this.prisma, roomId, supabaseAuthId);
    if (
      requester.queueStatus === ParticipantQueueStatus.LEFT ||
      (requester.role !== ParticipantRole.HOST_QM && requester.role !== ParticipantRole.CO_QM)
    ) {
      throw new ForbiddenException("Only active Queuemasters can manage guest claim codes");
    }

    const participant = await this.prisma.roomParticipant.findUnique({
      where: { id: participantId },
    });
    if (!participant || participant.roomId !== roomId) {
      throw new NotFoundException("Guest participant not found");
    }
    if (participant.userId !== null) {
      throw new BadRequestException("Guest profile has already been claimed");
    }
    return participant;
  }

  private async generateUniqueClaimCode(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      let code = "";
      for (let i = 0; i < 8; i++) {
        code += CLAIM_CODE_ALPHABET[randomInt(CLAIM_CODE_ALPHABET.length)];
      }
      const existing = await this.prisma.roomParticipant.findUnique({
        where: { guestClaimCode: code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    throw new BadRequestException("Unable to allocate unique guest claim code");
  }
}
