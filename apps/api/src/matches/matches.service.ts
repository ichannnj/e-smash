import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import {
  applyScorePoint,
  applyUndo,
  createInitialBwfState,
  type BwfMatchState,
  type MatchFormatKey,
  type ScorePointRecord,
  type SetScore,
} from "@esmash/shared";
import { PrismaService } from "../prisma/prisma.service";
import { RedlockService } from "../redis/redlock.service";
import { RoomsService } from "../rooms/rooms.service";
import { RoomsGateway } from "../rooms/rooms.gateway";
import { StatsService } from "../stats/stats.service";
import { MatchesConfirmQueue } from "./matches.confirm-queue";

const UMPIRE_LOCK_TTL_MS = 15 * 60 * 1000;
const CONFIRM_DELAY_MS = 60_000;

@Injectable()
export class MatchesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redlock: RedlockService,
    private readonly confirmQueue: MatchesConfirmQueue,
    private readonly roomsService: RoomsService,
    private readonly roomsGateway: RoomsGateway,
    private readonly statsService: StatsService,
  ) {}

  onModuleInit(): void {
    this.confirmQueue.registerHandler(async (matchId) => {
      await this.finalizeMatch(matchId);
    });
  }

  private umpireLockKey(matchId: string): string {
    return `lock:umpire:${matchId}`;
  }

  private async resolveUserId(supabaseAuthId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { supabaseAuthId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user.id;
  }

  async getMatch(matchId: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        players: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
                singlesRating: true,
                doublesRating: true,
              },
            },
          },
        },
        scoreEvents: { orderBy: { sequence: "desc" }, take: 1 },
      },
    });
    if (!match) {
      throw new NotFoundException("Match not found");
    }
    return {
      ...match,
      currentSequence: match.scoreEvents[0]?.sequence ?? 0,
    };
  }

  async claimUmpire(matchId: string, supabaseAuthId: string) {
    const userId = await this.resolveUserId(supabaseAuthId);
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException("Match not found");
    }
    if (match.status === "COMPLETED" || match.status === "CANCELLED") {
      throw new BadRequestException("Match is already finished");
    }

    const lockToken = await this.redlock.acquireLock(
      this.umpireLockKey(matchId),
      UMPIRE_LOCK_TTL_MS,
    );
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
    const userId = await this.resolveUserId(supabaseAuthId);
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException("Match not found");
    }
    if (match.umpireUserId && match.umpireUserId !== userId) {
      throw new ForbiddenException("Only the current umpire can release the lock");
    }

    if (lockToken) {
      await this.redlock.releaseLock(this.umpireLockKey(matchId), lockToken);
    }

    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: { umpireUserId: null, umpireLockedAt: null },
    });

    return { match: updated };
  }

  async scorePoint(
    matchId: string,
    supabaseAuthId: string,
    expectedSequence: number,
    scoringTeam: 1 | 2,
  ) {
    const userId = await this.resolveUserId(supabaseAuthId);
    const result = await this.prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        include: {
          scoreEvents: { orderBy: { sequence: "desc" }, take: 1 },
        },
      });
      if (!match) {
        throw new NotFoundException("Match not found");
      }
      if (match.status !== "LIVE") {
        throw new BadRequestException(`Match is ${match.status}, cannot score`);
      }

      const currentSeq = match.scoreEvents[0]?.sequence ?? 0;
      if (currentSeq !== expectedSequence) {
        throw new ConflictException(
          `Sequence mismatch: expected ${expectedSequence}, actual ${currentSeq}`,
        );
      }

      const format = match.format as MatchFormatKey;
      const existingSets = Array.isArray(match.setsJson)
        ? (match.setsJson as unknown as SetScore[])
        : [];
      const currentState: BwfMatchState =
        existingSets.length > 0
          ? {
              format,
              status: match.status,
              currentSet: match.currentSet,
              sets: existingSets,
              winningTeam: (match.winningTeam as 1 | 2 | null) ?? null,
            }
          : createInitialBwfState(format, "LIVE");

      const nextState = applyScorePoint(currentState, scoringTeam);
      const activeSet = nextState.sets.find((s) => s.setNumber === currentState.currentSet) ??
        nextState.sets[nextState.sets.length - 1] ?? {
          team1Score: 0,
          team2Score: 0,
        };

      const nextSequence = currentSeq + 1;
      await tx.scoreEvent.create({
        data: {
          matchId,
          sequence: nextSequence,
          setNumber: currentState.currentSet,
          scoringTeam,
          team1Score: activeSet.team1Score,
          team2Score: activeSet.team2Score,
          isUndo: false,
          actorUserId: userId,
        },
      });

      const confirmDeadline =
        nextState.status === "PENDING_CONFIRM" ? new Date(Date.now() + CONFIRM_DELAY_MS) : null;

      const updated = await tx.match.update({
        where: { id: matchId },
        data: {
          setsJson: nextState.sets as unknown as object[],
          currentSet: nextState.currentSet,
          status: nextState.status,
          winningTeam: nextState.winningTeam,
          confirmDeadline,
        },
      });

      return {
        updated,
        nextSequence,
        transitionedToConfirm: nextState.status === "PENDING_CONFIRM",
      };
    });

    if (result.transitionedToConfirm) {
      await this.confirmQueue.scheduleAutoConfirm(matchId, CONFIRM_DELAY_MS);
    }

    const snapshot = await this.roomsService.getRoomSnapshot(result.updated.roomId);
    this.roomsGateway.emitRoomSnapshot(result.updated.roomId, snapshot);

    return { match: result.updated, sequence: result.nextSequence };
  }

  async undoPoint(matchId: string, supabaseAuthId: string, expectedSequence: number) {
    const userId = await this.resolveUserId(supabaseAuthId);
    const result = await this.prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        include: {
          scoreEvents: { orderBy: { sequence: "asc" } },
        },
      });
      if (!match) {
        throw new NotFoundException("Match not found");
      }
      if (match.status !== "LIVE" && match.status !== "PENDING_CONFIRM") {
        throw new BadRequestException(`Cannot undo when match is ${match.status}`);
      }

      const currentSeq = match.scoreEvents[match.scoreEvents.length - 1]?.sequence ?? 0;
      if (currentSeq !== expectedSequence) {
        throw new ConflictException(
          `Sequence mismatch: expected ${expectedSequence}, actual ${currentSeq}`,
        );
      }

      const records: ScorePointRecord[] = match.scoreEvents.map((ev) => ({
        sequence: ev.sequence,
        setNumber: ev.setNumber,
        scoringTeam: ev.scoringTeam as 1 | 2,
        team1Score: ev.team1Score,
        team2Score: ev.team2Score,
        isUndo: ev.isUndo,
      }));

      const nextState = applyUndo(match.format as MatchFormatKey, records);
      const activeSet = nextState.sets.find((s) => s.setNumber === nextState.currentSet) ??
        nextState.sets[nextState.sets.length - 1] ?? {
          team1Score: 0,
          team2Score: 0,
        };

      const nextSequence = currentSeq + 1;
      await tx.scoreEvent.create({
        data: {
          matchId,
          sequence: nextSequence,
          setNumber: nextState.currentSet,
          scoringTeam: 1,
          team1Score: activeSet.team1Score,
          team2Score: activeSet.team2Score,
          isUndo: true,
          actorUserId: userId,
        },
      });

      const wasPendingConfirm = match.status === "PENDING_CONFIRM";
      const updated = await tx.match.update({
        where: { id: matchId },
        data: {
          setsJson: nextState.sets as unknown as object[],
          currentSet: nextState.currentSet,
          status: nextState.status,
          winningTeam: nextState.winningTeam,
          confirmDeadline: null,
        },
      });

      return { updated, nextSequence, wasPendingConfirm };
    });

    if (result.wasPendingConfirm) {
      await this.confirmQueue.cancelAutoConfirm(matchId);
    }

    const snapshot = await this.roomsService.getRoomSnapshot(result.updated.roomId);
    this.roomsGateway.emitRoomSnapshot(result.updated.roomId, snapshot);

    return { match: result.updated, sequence: result.nextSequence };
  }

  async confirmResult(matchId: string, supabaseAuthId: string) {
    const userId = await this.resolveUserId(supabaseAuthId);
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: { players: true },
    });
    if (!match) {
      throw new NotFoundException("Match not found");
    }
    if (match.status !== "PENDING_CONFIRM") {
      throw new BadRequestException("Match is not pending confirmation");
    }

    const player = match.players.find((p) => p.userId === userId);
    if (player) {
      await this.prisma.matchPlayer.update({
        where: { id: player.id },
        data: { confirmedResult: true },
      });
    }

    await this.confirmQueue.cancelAutoConfirm(matchId);
    return this.finalizeMatch(matchId);
  }

  async finalizeMatch(matchId: string) {
    const finalized = await this.prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        include: { players: true },
      });
      if (!match || match.status !== "PENDING_CONFIRM") {
        return null;
      }

      const completed = await tx.match.update({
        where: { id: matchId },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
        },
      });

      if (match.courtId) {
        await tx.court.updateMany({
          where: { id: match.courtId, currentMatchId: matchId },
          data: { currentMatchId: null },
        });
      }

      const participantIds = match.players.map((p) => p.participantId);
      if (participantIds.length > 0) {
        await tx.roomParticipant.updateMany({
          where: { id: { in: participantIds } },
          data: { queueStatus: "WAITING", gamesPlayed: { increment: 1 } },
        });
      }

      if (completed.winningTeam === 1 || completed.winningTeam === 2) {
        const winnerPids = match.players
          .filter((p) => p.team === completed.winningTeam)
          .map((p) => p.participantId);
        const loserPids = match.players
          .filter((p) => p.team !== completed.winningTeam)
          .map((p) => p.participantId);
        if (winnerPids.length > 0) {
          await tx.roomParticipant.updateMany({
            where: { id: { in: winnerPids } },
            data: { sessionWins: { increment: 1 } },
          });
        }
        if (loserPids.length > 0) {
          await tx.roomParticipant.updateMany({
            where: { id: { in: loserPids } },
            data: { sessionLosses: { increment: 1 } },
          });
        }
      }

      await this.statsService.recordCompletedMatch(tx, {
        id: completed.id,
        roomId: completed.roomId,
        matchType: completed.matchType,
        winningTeam: completed.winningTeam,
        players: match.players,
      });

      return { completed, players: match.players };
    });

    if (finalized) {
      await this.statsService.updateLeaderboards({
        id: finalized.completed.id,
        roomId: finalized.completed.roomId,
        matchType: finalized.completed.matchType,
        winningTeam: finalized.completed.winningTeam,
        players: finalized.players,
      });
      await this.redlock.releaseLock(this.umpireLockKey(matchId), "").catch(() => false);
      const snapshot = await this.roomsService.getRoomSnapshot(finalized.completed.roomId);
      this.roomsGateway.emitRoomSnapshot(finalized.completed.roomId, snapshot);
    }

    return finalized?.completed ?? null;
  }
}
