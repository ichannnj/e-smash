import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { RedlockService } from "../redis/redlock.service";
import { RoomsGateway } from "../rooms/rooms.gateway";
import { RoomsService } from "../rooms/rooms.service";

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
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException("Match not found");
    }
    if (match.status === "COMPLETED" || match.status === "CANCELLED") {
      throw new BadRequestException("Match is already finished");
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
        ...(match.status === "UP_NEXT" ? { status: "LIVE", startedAt: new Date() } : {}),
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
    if (match.umpireUserId && match.umpireUserId !== userId) {
      throw new ForbiddenException("Only the current umpire can release the lock");
    }

    if (lockToken) {
      await this.redlock.releaseLock(umpireLockKey(matchId), lockToken);
    }

    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: { umpireUserId: null, umpireLockedAt: null },
    });

    return { match: updated };
  }
}
