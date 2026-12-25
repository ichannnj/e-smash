import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { ClubMemberStatus, RoomVisibility } from "@prisma/client";
import {
  applyScorePoint,
  applyUndo,
  computeServingTeam,
  createInitialBwfState,
  isMatchNearEnd,
  type BwfMatchState,
  type MatchFormatKey,
  type ScorePointRecord,
  type SetScore,
} from "@esmash/shared";
import { WS_EVENTS } from "@esmash/shared";
import { PrismaService } from "../prisma/prisma.service";
import { RoomsGateway } from "../rooms/rooms.gateway";
import { RoomsService } from "../rooms/rooms.service";
import { MatchAlertsService } from "./match-alerts.service";
import { assertUndoAuthorized, isQmRole, requireActiveRoomParticipant } from "./match-auth.helper";
import { MatchFinalizationService } from "./match-finalization.service";
import { MatchUmpireService, resolveMatchUserId } from "./match-umpire.service";
import { MatchesConfirmQueue } from "./matches.confirm-queue";

const CONFIRM_DELAY_MS = 60_000;

@Injectable()
export class MatchesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly confirmQueue: MatchesConfirmQueue,
    private readonly roomsService: RoomsService,
    private readonly roomsGateway: RoomsGateway,
    private readonly umpireService: MatchUmpireService,
    private readonly finalizationService: MatchFinalizationService,
    private readonly matchAlerts: MatchAlertsService,
  ) {}

  onModuleInit(): void {
    this.confirmQueue.registerHandler(async (matchId) => {
      await this.finalizeMatch(matchId);
    });
  }

  async getMatch(matchId: string, supabaseAuthId: string) {
    const userId = await resolveMatchUserId(this.prisma, supabaseAuthId);
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        room: {
          select: {
            id: true,
            visibility: true,
            isRanked: true,
            clubId: true,
            club: { select: { visibility: true } },
          },
        },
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
        scoreEvents: { orderBy: { sequence: "asc" } },
      },
    });
    if (!match) {
      throw new NotFoundException("Match not found");
    }

    if (match.room.visibility === RoomVisibility.PRIVATE) {
      await requireActiveRoomParticipant(this.prisma, match.roomId, userId);
    } else if (match.room.club?.visibility === RoomVisibility.PRIVATE && match.room.clubId) {
      const [participant, clubMember] = await Promise.all([
        this.prisma.roomParticipant.findUnique({
          where: { roomId_userId: { roomId: match.roomId, userId } },
          select: { queueStatus: true },
        }),
        this.prisma.clubMember.findUnique({
          where: { clubId_userId: { clubId: match.room.clubId, userId } },
          select: { status: true },
        }),
      ]);
      const isActiveParticipant = participant != null && participant.queueStatus !== "LEFT";
      const isActiveClubMember = clubMember?.status === ClubMemberStatus.ACTIVE;
      if (!isActiveParticipant && !isActiveClubMember) {
        throw new ForbiddenException("Private club match access denied");
      }
    }

    const { room: _room, ...matchData } = match;
    const servingTeam = computeServingTeam(
      matchData.scoreEvents.map((ev) => ({
        sequence: ev.sequence,
        setNumber: ev.setNumber,
        scoringTeam: ev.scoringTeam as 1 | 2,
        team1Score: ev.team1Score,
        team2Score: ev.team2Score,
        isUndo: ev.isUndo,
      })),
    );
    return {
      ...matchData,
      isRanked: match.room.isRanked,
      scoreEvents: matchData.scoreEvents.slice(-1),
      currentSequence: matchData.scoreEvents[matchData.scoreEvents.length - 1]?.sequence ?? 0,
      servingTeam,
    };
  }

  claimUmpire(matchId: string, supabaseAuthId: string) {
    return this.umpireService.claimUmpire(matchId, supabaseAuthId);
  }

  releaseUmpire(matchId: string, supabaseAuthId: string, lockToken?: string) {
    return this.umpireService.releaseUmpire(matchId, supabaseAuthId, lockToken);
  }

  confirmResult(matchId: string, supabaseAuthId: string) {
    return this.finalizationService.confirmResult(matchId, supabaseAuthId);
  }

  finalizeMatch(matchId: string) {
    return this.finalizationService.finalizeMatch(matchId);
  }

  async scorePoint(
    matchId: string,
    supabaseAuthId: string,
    expectedSequence: number,
    scoringTeam: 1 | 2,
  ) {
    const userId = await resolveMatchUserId(this.prisma, supabaseAuthId);
    const result = await this.prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        include: {
          scoreEvents: { orderBy: { sequence: "desc" }, take: 1 },
          players: true,
          activeOnCourt: { select: { label: true } },
        },
      });
      if (!match) throw new NotFoundException("Match not found");
      const participant = await requireActiveRoomParticipant(tx, match.roomId, userId);
      if (match.umpireUserId !== userId && !isQmRole(participant.role)) {
        throw new ForbiddenException("Only the active umpire or a Queuemaster can score points");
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
      const activeSet = this.resolveActiveSet(nextState.sets, currentState.currentSet);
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
      const shouldAlertNearEnd =
        nextState.status === "LIVE" &&
        isMatchNearEnd(nextState) &&
        match.nearEndAlertedSet !== nextState.currentSet;
      const nearEndAt = shouldAlertNearEnd ? new Date() : undefined;

      const updated = await tx.match.update({
        where: { id: matchId },
        data: {
          setsJson: nextState.sets as unknown as object[],
          currentSet: nextState.currentSet,
          status: nextState.status,
          winningTeam: nextState.winningTeam,
          confirmDeadline,
          ...(shouldAlertNearEnd
            ? { nearEndAlertSentAt: nearEndAt, nearEndAlertedSet: nextState.currentSet }
            : {}),
        },
      });

      return {
        updated,
        nextSequence,
        players: match.players,
        courtLabel: match.activeOnCourt?.label ?? null,
        nearEnd: shouldAlertNearEnd
          ? {
              setNumber: nextState.currentSet,
              team1Score: activeSet.team1Score,
              team2Score: activeSet.team2Score,
            }
          : null,
        transitionedToConfirm: nextState.status === "PENDING_CONFIRM",
      };
    });

    if (result.transitionedToConfirm) {
      await this.confirmQueue.scheduleAutoConfirm(matchId, CONFIRM_DELAY_MS);
      this.matchAlerts.emitPendingConfirm(
        { ...result.updated, players: result.players },
        result.courtLabel,
      );
    }

    if (result.nearEnd) {
      await this.matchAlerts.emitNearEnd({
        matchId,
        roomId: result.updated.roomId,
        courtId: result.updated.courtId,
        courtLabel: result.courtLabel,
        setNumber: result.nearEnd.setNumber,
        team1Score: result.nearEnd.team1Score,
        team2Score: result.nearEnd.team2Score,
        matchType: result.updated.matchType,
        format: result.updated.format,
      });
    }

    this.gatewayScoreUpdated(result.updated, result.nextSequence);
    await this.broadcastRoom(result.updated.roomId);
    return { match: result.updated, sequence: result.nextSequence };
  }

  async undoPoint(matchId: string, supabaseAuthId: string, expectedSequence: number) {
    const userId = await resolveMatchUserId(this.prisma, supabaseAuthId);
    const result = await this.prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        include: {
          players: true,
          scoreEvents: { orderBy: { sequence: "asc" } },
        },
      });
      if (!match) throw new NotFoundException("Match not found");
      const participant = await requireActiveRoomParticipant(tx, match.roomId, userId);
      if (match.status !== "LIVE" && match.status !== "PENDING_CONFIRM") {
        throw new BadRequestException(`Cannot undo when match is ${match.status}`);
      }
      assertUndoAuthorized({
        status: match.status,
        userId,
        umpireUserId: match.umpireUserId,
        winningTeam: match.winningTeam,
        participantRole: participant.role,
        players: match.players,
      });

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
      const activeSet = this.resolveActiveSet(nextState.sets, nextState.currentSet);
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

    this.gatewayScoreUpdated(result.updated, result.nextSequence);
    await this.broadcastRoom(result.updated.roomId);
    return { match: result.updated, sequence: result.nextSequence };
  }

  private resolveActiveSet(sets: SetScore[], setNumber: number) {
    return (
      sets.find((s) => s.setNumber === setNumber) ??
      sets[sets.length - 1] ?? { team1Score: 0, team2Score: 0 }
    );
  }

  private gatewayScoreUpdated(
    match: { id: string; roomId: string; status: string },
    sequence: number,
  ) {
    const payload = {
      matchId: match.id,
      roomId: match.roomId,
      sequence,
      status: match.status,
    };
    this.roomsGateway.emitToMatch(match.id, WS_EVENTS.SERVER.MATCH_SCORE_UPDATED, payload);
    this.roomsGateway.emitToRoom(match.roomId, WS_EVENTS.SERVER.MATCH_SCORE_UPDATED, payload);
  }

  private async broadcastRoom(roomId: string) {
    const snapshot = await this.roomsService.getRoomSnapshot(roomId);
    this.roomsGateway.emitRoomSnapshot(roomId, snapshot);
  }
}
