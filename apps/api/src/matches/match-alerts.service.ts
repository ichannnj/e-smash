import { Injectable } from "@nestjs/common";
import { MatchStatus, ParticipantRole } from "@prisma/client";
import { WS_EVENTS, type MatchNearEndPayload } from "@esmash/shared";
import { PrismaService } from "../prisma/prisma.service";
import { buildMatchFinishedPayload } from "../rooms/court-call.helpers";
import { RoomsGateway } from "../rooms/rooms.gateway";

export interface NearEndNotice {
  matchId: string;
  roomId: string;
  courtId: string | null;
  courtLabel: string | null;
  setNumber: number;
  team1Score: number;
  team2Score: number;
  matchType: string;
  format: string;
}

/** Emits deduplicated near-end reminders and match-finished lifecycle alerts. */
@Injectable()
export class MatchAlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: RoomsGateway,
  ) {}

  async emitNearEnd(notice: NearEndNotice): Promise<void> {
    const [firstUpNext, qms] = await Promise.all([
      this.prisma.match.findFirst({
        where: {
          roomId: notice.roomId,
          id: { not: notice.matchId },
          status: MatchStatus.UP_NEXT,
        },
        orderBy: { createdAt: "asc" },
        include: { players: { select: { userId: true } } },
      }),
      this.prisma.roomParticipant.findMany({
        where: {
          roomId: notice.roomId,
          role: { in: [ParticipantRole.HOST_QM, ParticipantRole.CO_QM] },
          userId: { not: null },
        },
        select: { userId: true },
      }),
    ]);

    const recipients = new Set<string>();
    for (const player of firstUpNext?.players ?? []) {
      if (player.userId) recipients.add(player.userId);
    }
    for (const qm of qms) {
      if (qm.userId) recipients.add(qm.userId);
    }

    const payload: MatchNearEndPayload = {
      matchId: notice.matchId,
      roomId: notice.roomId,
      courtId: notice.courtId,
      courtLabel: notice.courtLabel,
      setNumber: notice.setNumber,
      team1Score: notice.team1Score,
      team2Score: notice.team2Score,
      matchType: notice.matchType,
      format: notice.format,
    };
    for (const userId of recipients) {
      this.gateway.emitToUser(userId, WS_EVENTS.SERVER.MATCH_NEAR_END, payload);
    }
  }

  emitPendingConfirm(
    match: {
      id: string;
      roomId: string;
      courtId: string | null;
      status: MatchStatus;
      winningTeam: number | null;
      setsJson: unknown;
      currentSet: number;
      players: Array<{ userId: string | null }>;
    },
    courtLabel: string | null,
  ): void {
    const payload = buildMatchFinishedPayload(match, "PENDING_CONFIRM", courtLabel);
    this.emitFinished(payload);
  }

  emitCompleted(args: {
    match: {
      id: string;
      roomId: string;
      courtId: string | null;
      status: MatchStatus;
      winningTeam: number | null;
      setsJson: unknown;
      currentSet: number;
    };
    players: Array<{
      userId: string | null;
      ratingBefore: number;
      ratingAfter: number | null;
      ratingDelta: number | null;
    }>;
    courtLabel: string | null;
  }): void {
    const roomPayload = buildMatchFinishedPayload(
      { ...args.match, players: args.players },
      "COMPLETED",
      args.courtLabel,
    );
    this.gateway.emitToMatch(args.match.id, WS_EVENTS.SERVER.MATCH_FINISHED, roomPayload);
    this.gateway.emitToRoom(args.match.roomId, WS_EVENTS.SERVER.MATCH_FINISHED, roomPayload);
    for (const player of args.players) {
      if (!player.userId) continue;
      const personalPayload = {
        ...roomPayload,
        ratingBefore: player.ratingBefore,
        ratingAfter: player.ratingAfter,
        ratingDelta: player.ratingDelta,
      };
      this.gateway.emitToUser(player.userId, WS_EVENTS.SERVER.MATCH_FINISHED, personalPayload);
    }
  }

  private emitFinished(payload: ReturnType<typeof buildMatchFinishedPayload>): void {
    for (const userId of new Set(payload.playerUserIds ?? [])) {
      this.gateway.emitToUser(userId, WS_EVENTS.SERVER.MATCH_FINISHED, payload);
    }
    this.gateway.emitToMatch(payload.matchId, WS_EVENTS.SERVER.MATCH_FINISHED, payload);
    this.gateway.emitToRoom(payload.roomId, WS_EVENTS.SERVER.MATCH_FINISHED, payload);
  }
}
