import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MatchStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RedlockService } from "../redis/redlock.service";
import { RoomsGateway } from "../rooms/rooms.gateway";
import { RoomsService } from "../rooms/rooms.service";
import { StatsService } from "../stats/stats.service";
import { MatchAlertsService } from "./match-alerts.service";
import { isQmRole, requireActiveRoomParticipant } from "./match-auth.helper";
import { MatchesConfirmQueue } from "./matches.confirm-queue";
import { resolveMatchUserId, umpireLockKey } from "./match-umpire.service";

/** Handles match result confirmation and atomic finalization + stats updates. */
@Injectable()
export class MatchFinalizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redlock: RedlockService,
    private readonly confirmQueue: MatchesConfirmQueue,
    private readonly roomsService: RoomsService,
    private readonly roomsGateway: RoomsGateway,
    private readonly statsService: StatsService,
    private readonly matchAlerts: MatchAlertsService,
  ) {}

  async confirmResult(matchId: string, supabaseAuthId: string) {
    const userId = await resolveMatchUserId(this.prisma, supabaseAuthId);
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        players: true,
        room: { select: { isRanked: true } },
      },
    });
    if (!match) {
      throw new NotFoundException("Match not found");
    }

    const participant = await requireActiveRoomParticipant(this.prisma, match.roomId, userId);

    if (match.status === MatchStatus.COMPLETED) {
      return match;
    }
    if (match.status !== MatchStatus.PENDING_CONFIRM) {
      throw new BadRequestException("Match is not pending confirmation");
    }

    const player = match.players.find((p) => p.userId === userId);
    const isQm = isQmRole(participant.role);
    if (match.room.isRanked) {
      const isLosingPlayer = Boolean(
        player && match.winningTeam != null && player.team !== match.winningTeam,
      );
      const isNonPlayingQm = isQm && !player;
      if (!isLosingPlayer && !isNonPlayingQm) {
        throw new ForbiddenException(
          "In ranked matches, early confirmation requires a losing-team player or non-playing Queuemaster",
        );
      }
    } else if (!player && !isQm) {
      throw new ForbiddenException(
        "Only match participants or a Queuemaster can confirm this match",
      );
    }

    if (player) {
      await this.prisma.matchPlayer.update({
        where: { id: player.id },
        data: { confirmedResult: true },
      });
    }

    await this.confirmQueue.cancelAutoConfirm(matchId);
    const finalized = await this.finalizeMatch(matchId);
    if (finalized) {
      return finalized;
    }
    return this.prisma.match.findUnique({ where: { id: matchId } });
  }

  async finalizeMatch(matchId: string) {
    const finalized = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.match.updateMany({
        where: { id: matchId, status: MatchStatus.PENDING_CONFIRM },
        data: {
          status: MatchStatus.COMPLETED,
          completedAt: now,
        },
      });
      if (claimed.count !== 1) {
        return null;
      }

      const completed = await tx.match.findUnique({
        where: { id: matchId },
        include: {
          players: true,
          room: { select: { clubId: true, isRanked: true } },
          activeOnCourt: { select: { label: true } },
        },
      });
      if (!completed) {
        return null;
      }

      if (completed.courtId) {
        await tx.court.updateMany({
          where: { id: completed.courtId, currentMatchId: matchId },
          data: { currentMatchId: null },
        });
      }

      const participantIds = completed.players.map((p) => p.participantId);
      if (participantIds.length > 0) {
        await tx.roomParticipant.updateMany({
          where: { id: { in: participantIds } },
          data: {
            queueStatus: "WAITING",
            gamesPlayed: { increment: 1 },
            queuedSince: now,
          },
        });
      }

      if (completed.winningTeam === 1 || completed.winningTeam === 2) {
        const winnerPids = completed.players
          .filter((p) => p.team === completed.winningTeam)
          .map((p) => p.participantId);
        const loserPids = completed.players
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
        players: completed.players,
        clubId: completed.room.clubId,
        isRanked: completed.room.isRanked,
      });

      const finalizedPlayers = await tx.matchPlayer.findMany({ where: { matchId } });
      return {
        completed,
        players: finalizedPlayers,
        isRanked: completed.room.isRanked,
        courtLabel: completed.activeOnCourt?.label ?? null,
      };
    });

    if (finalized) {
      await this.statsService.updateLeaderboards({
        id: finalized.completed.id,
        roomId: finalized.completed.roomId,
        matchType: finalized.completed.matchType,
        winningTeam: finalized.completed.winningTeam,
        players: finalized.players,
        isRanked: finalized.isRanked,
      });
      await this.redlock.forceRelease(umpireLockKey(matchId)).catch(() => undefined);
      this.matchAlerts.emitCompleted({
        match: finalized.completed,
        players: finalized.players,
        courtLabel: finalized.courtLabel,
      });
      const snapshot = await this.roomsService.getRoomSnapshot(finalized.completed.roomId);
      this.roomsGateway.emitRoomSnapshot(finalized.completed.roomId, snapshot);
    }

    return finalized?.completed ?? null;
  }
}
