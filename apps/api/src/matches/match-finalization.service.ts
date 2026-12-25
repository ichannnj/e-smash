import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { RedlockService } from "../redis/redlock.service";
import { RoomsGateway } from "../rooms/rooms.gateway";
import { RoomsService } from "../rooms/rooms.service";
import { StatsService } from "../stats/stats.service";
import { MatchAlertsService } from "./match-alerts.service";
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
        include: {
          players: true,
          room: { select: { clubId: true, isRanked: true } },
          activeOnCourt: { select: { label: true } },
        },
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
        clubId: match.room.clubId,
        isRanked: match.room.isRanked,
      });

      const finalizedPlayers = await tx.matchPlayer.findMany({ where: { matchId } });
      return {
        completed,
        players: finalizedPlayers,
        isRanked: match.room.isRanked,
        courtLabel: match.activeOnCourt?.label ?? null,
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
      await this.redlock.releaseLock(umpireLockKey(matchId), "").catch(() => false);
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
