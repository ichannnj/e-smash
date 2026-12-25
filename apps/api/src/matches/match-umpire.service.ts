import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MatchStatus, ParticipantQueueStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RedlockService } from "../redis/redlock.service";
import { RoomsGateway } from "../rooms/rooms.gateway";
import { RoomsService } from "../rooms/rooms.service";
import { isQmRole, requireActiveRoomParticipant } from "./match-auth.helper";

const UMPIRE_LOCK_TTL_MS = 15 * 60 * 1000;

export function umpireLockKey(matchId: string): string {
  return `lock:umpire:${matchId}`;
}

export async function resolveMatchUserId(
  prisma: PrismaService,
  supabaseAuthId: string,
): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { supabaseAuthId },
    select: { id: true },
  });
  if (!user) {
    throw new NotFoundException("User not found");
  }
  return user.id;
}

/** Handles distributed Redlock acquisition and release for match umpires. */
@Injectable()
export class MatchUmpireService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redlock: RedlockService,
    private readonly roomsService: RoomsService,
    private readonly roomsGateway: RoomsGateway,
  ) {}

  async claimUmpire(matchId: string, supabaseAuthId: string) {
    const userId = await resolveMatchUserId(this.prisma, supabaseAuthId);
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        players: { select: { userId: true, participantId: true } },
        room: { select: { id: true, isRanked: true } },
      },
    });
    if (!match) {
      throw new NotFoundException("Match not found");
    }

    const participant = await requireActiveRoomParticipant(this.prisma, match.roomId, userId);

    if (match.status !== MatchStatus.LIVE) {
      throw new BadRequestException("Umpire can only be claimed on LIVE matches");
    }

    const isPlaying = match.players.some((p) => p.userId === userId);
    const isQm = isQmRole(participant.role);
    if (match.room.isRanked && isPlaying && !isQm) {
      const bystanderCount = await this.prisma.roomParticipant.count({
        where: {
          roomId: match.roomId,
          queueStatus: { not: ParticipantQueueStatus.LEFT },
          userId: { not: null },
          id: { notIn: match.players.map((p) => p.participantId) },
        },
      });
      if (bystanderCount > 0) {
        throw new ForbiddenException(
          "In ranked rooms, a non-playing participant or Queuemaster must umpire when available",
        );
      }
    }

    const lockToken = await this.redlock.acquireLock(umpireLockKey(matchId), UMPIRE_LOCK_TTL_MS);
    if (!lockToken) {
      throw new ConflictException("Umpire lock is already held");
    }

    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: {
        umpireUserId: userId,
        umpireLockedAt: new Date(),
      },
      include: { players: true },
    });

    const snapshot = await this.roomsService.getRoomSnapshot(updated.roomId);
    this.roomsGateway.emitRoomSnapshot(updated.roomId, snapshot);

    return { match: updated, lockToken };
  }

  async releaseUmpire(matchId: string, supabaseAuthId: string, lockToken?: string) {
    const userId = await resolveMatchUserId(this.prisma, supabaseAuthId);
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException("Match not found");
    }

    const participant = await requireActiveRoomParticipant(this.prisma, match.roomId, userId);
    const isQm = isQmRole(participant.role);
    if (match.umpireUserId && match.umpireUserId !== userId && !isQm) {
      throw new ForbiddenException("Only the current umpire or a Queuemaster can release the lock");
    }

    if (lockToken) {
      await this.redlock.releaseLock(umpireLockKey(matchId), lockToken);
    } else if (isQm) {
      await this.redlock.forceRelease(umpireLockKey(matchId)).catch(() => undefined);
    }

    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: { umpireUserId: null, umpireLockedAt: null },
    });

    return { match: updated };
  }
}
