import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { MatchStatus, ParticipantQueueStatus, ParticipantRole, RoomStatus } from "@prisma/client";
import { WS_EVENTS } from "@esmash/shared";
import { PrismaService } from "../prisma/prisma.service";
import { RedlockService } from "../redis/redlock.service";
import { CourtCallQueue } from "./court-call.queue";
import {
  COURT_CALL_EXTEND_MS,
  eligibleHumanPlayers,
  emitMatchStarted,
  lockedInHumanPlayers,
  playerDisplayName,
} from "./court-call.helpers";
import {
  emitRoomSnapshot,
  loadCourtLabel,
  requireQmMatch,
  withCourtLock,
} from "./court-call.support";
import { RoomsGateway } from "./rooms.gateway";

const PLAYER_INCLUDE = {
  players: {
    include: { user: { select: { displayName: true } }, participant: true },
  },
} as const;

/** Court Call transitions: Lock In, Extend, Cancel, Guest toggle and timeout notice. */
@Injectable()
export class CourtCallService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redlock: RedlockService,
    private readonly courtCallQueue: CourtCallQueue,
    private readonly gateway: RoomsGateway,
  ) {}

  onModuleInit(): void {
    this.courtCallQueue.registerHandler(async (matchId, callAttempt) => {
      await this.handleCourtCallTimeout(matchId, callAttempt);
    });
  }

  async lockInForMatch(matchId: string, supabaseAuthId: string) {
    const user = await this.prisma.user.findUnique({
      where: { supabaseAuthId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException("User not found");

    const preMatch = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, roomId: true, courtId: true, status: true },
    });
    if (!preMatch) throw new NotFoundException("Match not found");

    return withCourtLock(this.redlock, preMatch.courtId, async () => {
      const result = await this.prisma.$transaction(async (tx) => {
        const match = await tx.match.findUnique({
          where: { id: matchId },
          include: PLAYER_INCLUDE,
        });
        if (!match) throw new NotFoundException("Match not found");
        const player = match.players.find((p) => p.userId === user.id);
        if (!player) throw new ForbiddenException("You are not a player in this match");

        if (match.status === MatchStatus.LIVE) {
          return { match, roomId: match.roomId, started: false, alreadyLive: true };
        }
        if (match.status !== MatchStatus.COURT_CALL) {
          throw new BadRequestException(`Match is ${match.status}, not in a Court Call`);
        }

        const now = new Date();
        await tx.matchPlayer.updateMany({
          where: { matchId, userId: user.id, lockedInAt: null },
          data: { lockedInAt: now },
        });
        const updatedPlayers = match.players.map((entry) =>
          entry.userId === user.id && entry.lockedInAt === null
            ? { ...entry, lockedInAt: now }
            : entry,
        );
        const updatedMatch = { ...match, players: updatedPlayers };
        const remaining = updatedPlayers.filter((entry) => entry.lockedInAt === null).length;

        if (remaining === 0) {
          const cas = await tx.match.updateMany({
            where: { id: matchId, status: MatchStatus.COURT_CALL, callAttempt: match.callAttempt },
            data: { status: MatchStatus.LIVE, startedAt: now, callDeadline: null },
          });
          if (cas.count === 1) {
            await tx.roomParticipant.updateMany({
              where: { id: { in: match.players.map((p) => p.participantId) } },
              data: { queueStatus: ParticipantQueueStatus.PLAYING },
            });
            await tx.room.updateMany({
              where: { id: match.roomId, status: RoomStatus.OPEN },
              data: { status: RoomStatus.ACTIVE },
            });
            return {
              match: updatedMatch,
              roomId: match.roomId,
              started: true,
              callAttempt: match.callAttempt,
            };
          }
        }

        return {
          match: updatedMatch,
          roomId: match.roomId,
          started: false,
          callAttempt: match.callAttempt,
        };
      });

      if (result.started) {
        await this.courtCallQueue.cancelCourtCall(matchId, result.callAttempt ?? 0);
        const courtLabel = await loadCourtLabel(this.prisma, result.match.courtId);
        const courtId = result.match.courtId;
        if (courtId) {
          emitMatchStarted(this.gateway, result.match, courtId, courtLabel);
        }
        this.gateway.emitToRoom(result.roomId, WS_EVENTS.SERVER.COURT_CALL_UPDATED, {
          matchId,
          roomId: result.roomId,
          courtId,
          courtLabel,
          callAttempt: result.callAttempt ?? 0,
          status: MatchStatus.LIVE,
          callDeadline: null,
          lockedInCount: lockedInHumanPlayers(result.match),
          eligibleCount: eligibleHumanPlayers(result.match),
        });
      } else if (!("alreadyLive" in result) || !result.alreadyLive) {
        this.gateway.emitToRoom(result.roomId, WS_EVENTS.SERVER.COURT_CALL_UPDATED, {
          matchId,
          roomId: result.roomId,
          courtId: result.match.courtId,
          courtLabel: await loadCourtLabel(this.prisma, result.match.courtId),
          callAttempt: result.callAttempt ?? result.match.callAttempt,
          status: MatchStatus.COURT_CALL,
          callDeadline: result.match.callDeadline?.toISOString() ?? null,
          lockedInCount: lockedInHumanPlayers(result.match),
          eligibleCount: eligibleHumanPlayers(result.match),
        });
      }

      return emitRoomSnapshot(this.prisma, this.gateway, result.roomId);
    });
  }

  async extendCourtCall(matchId: string, supabaseAuthId: string) {
    const pre = await requireQmMatch(this.prisma, matchId, supabaseAuthId);
    return withCourtLock(this.redlock, pre.courtId, async () => {
      const now = new Date();
      const result = await this.prisma.$transaction(async (tx) => {
        const match = await tx.match.findUnique({
          where: { id: matchId },
          include: PLAYER_INCLUDE,
        });
        if (!match) throw new NotFoundException("Match not found");
        if (match.status !== MatchStatus.COURT_CALL) {
          throw new BadRequestException("Match is not in a Court Call");
        }
        const base = match.callDeadline
          ? Math.max(now.getTime(), match.callDeadline.getTime())
          : now.getTime();
        const callDeadline = new Date(base + COURT_CALL_EXTEND_MS);
        const nextAttempt = match.callAttempt + 1;
        const cas = await tx.match.updateMany({
          where: { id: matchId, status: MatchStatus.COURT_CALL, callAttempt: match.callAttempt },
          data: { callDeadline, callAttempt: nextAttempt },
        });
        if (cas.count !== 1) throw new ConflictException("Court Call changed, refresh and retry");
        return { match, callDeadline, nextAttempt, previousAttempt: match.callAttempt };
      });

      await this.courtCallQueue.cancelCourtCall(matchId, result.previousAttempt);
      await this.courtCallQueue
        .scheduleCourtCall(
          matchId,
          result.nextAttempt,
          result.callDeadline.getTime() - now.getTime(),
        )
        .catch(() => undefined);

      const courtLabel = await loadCourtLabel(this.prisma, result.match.courtId);
      this.gateway.emitToRoom(result.match.roomId, WS_EVENTS.SERVER.COURT_CALL_UPDATED, {
        matchId,
        roomId: result.match.roomId,
        courtId: result.match.courtId,
        courtLabel,
        callAttempt: result.nextAttempt,
        status: MatchStatus.COURT_CALL,
        callDeadline: result.callDeadline.toISOString(),
        lockedInCount: lockedInHumanPlayers(result.match),
        eligibleCount: eligibleHumanPlayers(result.match),
      });
      return emitRoomSnapshot(this.prisma, this.gateway, result.match.roomId);
    });
  }

  async cancelCourtCall(matchId: string, supabaseAuthId: string) {
    const pre = await requireQmMatch(this.prisma, matchId, supabaseAuthId);
    return withCourtLock(this.redlock, pre.courtId, async () => {
      const result = await this.prisma.$transaction(async (tx) => {
        const match = await tx.match.findUnique({ where: { id: matchId } });
        if (!match) throw new NotFoundException("Match not found");
        if (match.status !== MatchStatus.COURT_CALL) {
          throw new BadRequestException("Match is not in a Court Call");
        }
        const cas = await tx.match.updateMany({
          where: { id: matchId, status: MatchStatus.COURT_CALL, callAttempt: match.callAttempt },
          data: { status: MatchStatus.UP_NEXT, courtId: null, callDeadline: null },
        });
        if (cas.count !== 1) throw new ConflictException("Court Call changed, refresh and retry");
        await tx.matchPlayer.updateMany({ where: { matchId }, data: { lockedInAt: null } });
        if (match.courtId) {
          await tx.court.updateMany({
            where: { id: match.courtId, currentMatchId: matchId },
            data: { currentMatchId: null },
          });
        }
        return { match, previousAttempt: match.callAttempt };
      });

      await this.courtCallQueue.cancelCourtCall(matchId, result.previousAttempt);
      const courtLabel = await loadCourtLabel(this.prisma, result.match.courtId);
      this.gateway.emitToRoom(result.match.roomId, WS_EVENTS.SERVER.COURT_CALL_UPDATED, {
        matchId,
        roomId: result.match.roomId,
        courtId: result.match.courtId,
        courtLabel,
        callAttempt: result.previousAttempt,
        status: MatchStatus.UP_NEXT,
        callDeadline: null,
      });
      return emitRoomSnapshot(this.prisma, this.gateway, result.match.roomId);
    });
  }

  async toggleGuestLockIn(
    matchId: string,
    participantId: string,
    supabaseAuthId: string,
    lockedIn: boolean,
  ) {
    const pre = await requireQmMatch(this.prisma, matchId, supabaseAuthId);
    return withCourtLock(this.redlock, pre.courtId, async () => {
      const result = await this.prisma.$transaction(async (tx) => {
        const match = await tx.match.findUnique({
          where: { id: matchId },
          include: PLAYER_INCLUDE,
        });
        if (!match) throw new NotFoundException("Match not found");
        if (match.status !== MatchStatus.COURT_CALL) {
          throw new BadRequestException("Match is not in a Court Call");
        }
        const player = match.players.find((p) => p.participantId === participantId);
        if (!player) throw new NotFoundException("Player not found in match");
        if (player.userId !== null) {
          throw new BadRequestException("Only walk-in guest players can be toggled");
        }

        const lockedAt = lockedIn ? new Date() : null;
        await tx.matchPlayer.update({
          where: { matchId_participantId: { matchId, participantId } },
          data: { lockedInAt: lockedAt },
        });
        const updatedPlayers = match.players.map((entry) =>
          entry.participantId === participantId ? { ...entry, lockedInAt: lockedAt } : entry,
        );
        const updatedMatch = { ...match, players: updatedPlayers };
        const remaining = updatedPlayers.filter((entry) => entry.lockedInAt === null).length;
        let started = false;
        if (lockedIn && remaining === 0) {
          const cas = await tx.match.updateMany({
            where: { id: matchId, status: MatchStatus.COURT_CALL, callAttempt: match.callAttempt },
            data: {
              status: MatchStatus.LIVE,
              startedAt: new Date(),
              callDeadline: null,
            },
          });
          if (cas.count === 1) {
            started = true;
            await tx.roomParticipant.updateMany({
              where: { id: { in: match.players.map((p) => p.participantId) } },
              data: { queueStatus: ParticipantQueueStatus.PLAYING },
            });
            await tx.room.updateMany({
              where: { id: match.roomId, status: RoomStatus.OPEN },
              data: { status: RoomStatus.ACTIVE },
            });
          }
        }
        return { match: updatedMatch, started, callAttempt: match.callAttempt };
      });

      const courtLabel = await loadCourtLabel(this.prisma, result.match.courtId);
      if (result.started) {
        await this.courtCallQueue.cancelCourtCall(matchId, result.callAttempt);
        if (result.match.courtId) {
          emitMatchStarted(this.gateway, result.match, result.match.courtId, courtLabel);
        }
      }
      this.gateway.emitToRoom(result.match.roomId, WS_EVENTS.SERVER.COURT_CALL_UPDATED, {
        matchId,
        roomId: result.match.roomId,
        courtId: result.match.courtId,
        courtLabel,
        callAttempt: result.callAttempt,
        status: result.started ? MatchStatus.LIVE : MatchStatus.COURT_CALL,
        callDeadline: result.started ? null : (result.match.callDeadline?.toISOString() ?? null),
        lockedInCount: lockedInHumanPlayers(result.match),
        eligibleCount: eligibleHumanPlayers(result.match),
      });
      return emitRoomSnapshot(this.prisma, this.gateway, result.match.roomId);
    });
  }

  async handleCourtCallTimeout(matchId: string, callAttempt: number): Promise<void> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: PLAYER_INCLUDE,
    });
    if (!match || match.status !== MatchStatus.COURT_CALL || match.callAttempt !== callAttempt) {
      return;
    }

    const missing = match.players.filter((player) => player.lockedInAt === null);
    const missingPlayerNames = missing.map((player) => playerDisplayName(player));
    const qms = await this.prisma.roomParticipant.findMany({
      where: {
        roomId: match.roomId,
        role: { in: [ParticipantRole.HOST_QM, ParticipantRole.CO_QM] },
        userId: { not: null },
      },
      select: { userId: true },
    });
    const courtLabel = await loadCourtLabel(this.prisma, match.courtId);
    const payload = {
      matchId,
      roomId: match.roomId,
      courtId: match.courtId,
      courtLabel,
      callAttempt,
      status: MatchStatus.COURT_CALL,
      expired: true,
      missingPlayerNames,
      callDeadline: match.callDeadline?.toISOString() ?? null,
      lockedInCount: lockedInHumanPlayers(match),
      eligibleCount: eligibleHumanPlayers(match),
    };
    for (const qm of qms) {
      if (qm.userId) {
        this.gateway.emitToUser(qm.userId, WS_EVENTS.SERVER.COURT_CALL_UPDATED, payload);
      }
    }
  }
}
