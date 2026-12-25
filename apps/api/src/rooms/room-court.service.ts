import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { MatchStatus, ParticipantQueueStatus, ParticipantRole, RoomStatus } from "@prisma/client";
import { WS_EVENTS } from "@esmash/shared";
import { buildCourtCallPushAlert } from "../notifications/push-alerts";
import { PushNotificationsService } from "../notifications/push-notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { RedlockService } from "../redis/redlock.service";
import { CourtCallQueue } from "./court-call.queue";
import {
  buildCourtCallPayload,
  COURT_CALL_TIMEOUT_MS,
  COURT_LOCK_TTL_MS,
  courtLockKey,
  emitMatchStarted,
  type CourtCallMatchInput,
} from "./court-call.helpers";
import { RoomsGateway } from "./rooms.gateway";
import { fetchRoomSnapshot, requireRoomParticipant } from "./room-snapshot.helper";

export interface AddCourtInput {
  label?: string;
}

const PLAYER_USER_SELECT = { displayName: true } as const;

/** Handles court creation, instant launches, and starting a Court Call. */
@Injectable()
export class RoomCourtService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: RoomsGateway,
    @Optional() private readonly redlock?: RedlockService,
    @Optional() private readonly courtCallQueue?: CourtCallQueue,
    @Optional() private readonly pushNotifications?: PushNotificationsService,
  ) {}

  async launchMatchOnCourt(
    roomId: string,
    courtId: string,
    requesterUserId: string,
    matchId: string,
  ) {
    const requester = await requireRoomParticipant(this.prisma, roomId, requesterUserId);
    this.requireQm(requester.role);

    return this.withCourtLock(courtId, async () => {
      const result = await this.prisma.$transaction(async (tx) => {
        const court = await tx.court.findFirst({ where: { id: courtId, roomId } });
        if (!court) throw new NotFoundException("Court not found in room");
        if (court.currentMatchId && court.currentMatchId !== matchId) {
          throw new BadRequestException("Court already has an active match");
        }

        const match = await tx.match.findFirst({
          where: {
            id: matchId,
            roomId,
            status: { in: [MatchStatus.UP_NEXT, MatchStatus.COURT_CALL] },
          },
          include: {
            players: {
              include: { user: { select: PLAYER_USER_SELECT }, participant: true },
            },
          },
        });
        if (!match) throw new NotFoundException("UP_NEXT or COURT_CALL match not found");
        if (match.status === MatchStatus.COURT_CALL && match.courtId !== courtId) {
          throw new BadRequestException("Match is called to another court");
        }
        if (match.status === MatchStatus.UP_NEXT && court.currentMatchId) {
          throw new BadRequestException("Court already has an active match");
        }

        await tx.match.update({
          where: { id: matchId },
          data: {
            courtId,
            status: MatchStatus.LIVE,
            startedAt: new Date(),
            callDeadline: null,
          },
        });
        await tx.court.update({ where: { id: courtId }, data: { currentMatchId: matchId } });
        await tx.room.updateMany({
          where: { id: roomId, status: RoomStatus.OPEN },
          data: { status: RoomStatus.ACTIVE },
        });

        const participantIds = match.players.map((p) => p.participantId);
        if (participantIds.length > 0) {
          await tx.roomParticipant.updateMany({
            where: { id: { in: participantIds } },
            data: { queueStatus: ParticipantQueueStatus.PLAYING },
          });
        }

        return { match, wasCourtCall: match.status === MatchStatus.COURT_CALL };
      });

      if (result.wasCourtCall && this.courtCallQueue) {
        await this.courtCallQueue.cancelCourtCall(matchId, result.match.callAttempt);
      }
      emitMatchStarted(this.gateway, result.match, courtId, await this.courtLabel(courtId));
      return this.emitSnapshot(roomId);
    });
  }

  async callMatchToCourt(
    roomId: string,
    courtId: string,
    requesterUserId: string,
    matchId: string,
  ) {
    const requester = await requireRoomParticipant(this.prisma, roomId, requesterUserId);
    this.requireQm(requester.role);

    return this.withCourtLock(courtId, async () => {
      const now = new Date();
      const result = await this.prisma.$transaction(async (tx) => {
        const court = await tx.court.findFirst({ where: { id: courtId, roomId } });
        if (!court) throw new NotFoundException("Court not found in room");
        if (court.currentMatchId) {
          throw new BadRequestException("Court already has an active match");
        }
        const room = await tx.room.findUnique({
          where: { id: roomId },
          select: { requireCourtCheckIn: true },
        });
        const match = await tx.match.findFirst({
          where: { id: matchId, roomId, status: MatchStatus.UP_NEXT },
          include: {
            players: {
              include: { user: { select: PLAYER_USER_SELECT }, participant: true },
            },
          },
        });
        if (!match) throw new NotFoundException("UP_NEXT match not found");

        await tx.court.update({ where: { id: courtId }, data: { currentMatchId: matchId } });
        await tx.room.updateMany({
          where: { id: roomId, status: RoomStatus.OPEN },
          data: { status: RoomStatus.ACTIVE },
        });

        if (!room?.requireCourtCheckIn) {
          await tx.match.update({
            where: { id: matchId },
            data: {
              courtId,
              status: MatchStatus.LIVE,
              startedAt: now,
              callDeadline: null,
              callAttempt: { increment: 1 },
            },
          });
          const participantIds = match.players.map((p) => p.participantId);
          if (participantIds.length > 0) {
            await tx.roomParticipant.updateMany({
              where: { id: { in: participantIds } },
              data: { queueStatus: ParticipantQueueStatus.PLAYING },
            });
          }
          return {
            mode: "LIVE" as const,
            match,
            courtLabel: court.label,
            callAttempt: match.callAttempt + 1,
          };
        }

        const callAttempt = match.callAttempt + 1;
        const callDeadline = new Date(now.getTime() + COURT_CALL_TIMEOUT_MS);
        await tx.match.update({
          where: { id: matchId },
          data: {
            courtId,
            status: MatchStatus.COURT_CALL,
            callAttempt,
            callDeadline,
            startedAt: null,
          },
        });
        await tx.matchPlayer.updateMany({
          where: { matchId, userId: null },
          data: { lockedInAt: now },
        });
        return {
          mode: "COURT_CALL" as const,
          match,
          courtLabel: court.label,
          callAttempt,
          callDeadline,
        };
      });

      if (result.mode === "COURT_CALL") {
        if (this.courtCallQueue) {
          await this.courtCallQueue
            .scheduleCourtCall(matchId, result.callAttempt, COURT_CALL_TIMEOUT_MS)
            .catch(() => undefined);
        }
        const payload = buildCourtCallPayload(
          {
            ...result.match,
            courtId,
            callAttempt: result.callAttempt,
            callDeadline: result.callDeadline,
          } as CourtCallMatchInput,
          result.courtLabel,
          result.callAttempt,
          result.callDeadline,
          now,
        );
        const userIds = result.match.players
          .map((p) => p.userId)
          .filter((id): id is string => id !== null);
        for (const userId of new Set(userIds)) {
          this.gateway.emitToUser(userId, WS_EVENTS.SERVER.COURT_CALL, payload);
        }
        if (this.pushNotifications) {
          await this.pushNotifications
            .notifyUsersIfOffline(userIds, buildCourtCallPushAlert(payload))
            .catch(() => undefined);
        }
      } else {
        emitMatchStarted(this.gateway, result.match, courtId, result.courtLabel);
      }
      return this.emitSnapshot(roomId);
    });
  }

  async addCourt(roomId: string, requesterUserId: string, input: AddCourtInput) {
    const requester = await requireRoomParticipant(this.prisma, roomId, requesterUserId);
    this.requireQm(requester.role);

    const count = await this.prisma.court.count({ where: { roomId } });
    const sortOrder = count + 1;
    await this.prisma.court.create({
      data: {
        roomId,
        sortOrder,
        label: input.label?.trim() || `Court ${sortOrder}`,
      },
    });
    return this.emitSnapshot(roomId);
  }

  private requireQm(role: ParticipantRole): void {
    if (role !== ParticipantRole.HOST_QM && role !== ParticipantRole.CO_QM) {
      throw new ForbiddenException("Only HOST_QM or CO_QM can manage courts");
    }
  }

  private async withCourtLock<T>(courtId: string, fn: () => Promise<T>): Promise<T> {
    if (!this.redlock) return fn();
    const key = courtLockKey(courtId);
    const token = await this.redlock.acquireLock(key, COURT_LOCK_TTL_MS);
    if (!token) throw new ConflictException("Court is busy, please retry");
    try {
      return await fn();
    } finally {
      await this.redlock.releaseLock(key, token).catch(() => false);
    }
  }

  private async courtLabel(courtId: string): Promise<string> {
    const court = await this.prisma.court.findUnique({
      where: { id: courtId },
      select: { label: true },
    });
    return court?.label ?? "Court";
  }

  private async emitSnapshot(roomId: string) {
    const snapshot = await fetchRoomSnapshot(this.prisma, roomId);
    this.gateway.emitRoomSnapshot(roomId, snapshot);
    return snapshot;
  }
}
