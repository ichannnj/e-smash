import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  MatchFormat,
  MatchStatus,
  MatchType,
  ParticipantQueueStatus,
  ParticipantRole,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RoomsGateway } from "../rooms/rooms.gateway";
import { RoomsService } from "../rooms/rooms.service";
import { OverrideUpNextDto } from "./dto/queue.dto";
import {
  CandidatePlayer,
  RecentMatchHistory,
  findBestDoublesMatch,
  findBestSinglesMatch,
  pairKey,
  selectCandidates,
} from "./matchmaker";

@Injectable()
export class QueueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly roomsService: RoomsService,
    private readonly roomsGateway: RoomsGateway,
  ) {}

  async getQueueState(roomId: string, supabaseAuthId: string) {
    await this.requireParticipant(roomId, supabaseAuthId);

    const [participants, upNextMatches] = await Promise.all([
      this.prisma.roomParticipant.findMany({
        where: { roomId },
        include: {
          user: {
            select: { id: true, displayName: true, singlesRating: true, doublesRating: true },
          },
        },
        orderBy: [{ queuedSince: "asc" }, { gamesPlayed: "asc" }],
      }),
      this.prisma.match.findMany({
        where: { roomId, status: MatchStatus.UP_NEXT },
        include: {
          players: {
            include: {
              user: {
                select: { id: true, displayName: true, singlesRating: true, doublesRating: true },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return { participants, upNextMatches };
  }

  async toggleBench(
    roomId: string,
    targetUserId: string,
    supabaseAuthId: string,
    status: "WAITING" | "BENCHED",
  ) {
    const actor = await this.requireParticipant(roomId, supabaseAuthId);
    const isQm = actor.role === ParticipantRole.HOST_QM || actor.role === ParticipantRole.CO_QM;
    if (actor.userId !== targetUserId && !isQm) {
      throw new ForbiddenException("Only Queuemasters can bench or unbench other players");
    }

    const updated = await this.prisma.roomParticipant.update({
      where: { roomId_userId: { roomId, userId: targetUserId } },
      data: {
        queueStatus:
          status === "BENCHED" ? ParticipantQueueStatus.PAUSED : ParticipantQueueStatus.WAITING,
        ...(status === "WAITING" ? { queuedSince: new Date() } : {}),
      },
    });

    await this.broadcastSnapshot(roomId);
    return updated;
  }

  async generateUpNext(roomId: string, supabaseAuthId: string, requestedType?: MatchType) {
    await this.requireQm(roomId, supabaseAuthId);

    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException("Room not found");

    const matchType = requestedType ?? room.preferredType;
    const requiredPlayers = matchType === MatchType.DOUBLES ? 4 : 2;
    const candidateWindow = matchType === MatchType.DOUBLES ? 8 : 4;

    const [waiting, recentMatches] = await Promise.all([
      this.prisma.roomParticipant.findMany({
        where: { roomId, queueStatus: ParticipantQueueStatus.WAITING },
        include: { user: { select: { id: true, singlesRating: true, doublesRating: true } } },
      }),
      this.prisma.match.findMany({
        where: {
          roomId,
          status: { in: [MatchStatus.COMPLETED, MatchStatus.LIVE, MatchStatus.UP_NEXT] },
        },
        include: { players: true },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    if (waiting.length < requiredPlayers) {
      throw new BadRequestException(
        `Need at least ${requiredPlayers} waiting players for ${matchType}`,
      );
    }

    const participantByUserId = new Map(
      waiting.filter((p) => p.userId !== null && p.user !== null).map((p) => [p.userId!, p]),
    );
    const candidates: CandidatePlayer[] = selectCandidates(
      waiting
        .filter((p) => p.userId !== null && p.user !== null)
        .map((p) => ({
          userId: p.userId!,
          rating: room.clubId
            ? p.effectiveRating
            : matchType === MatchType.DOUBLES
              ? p.user!.doublesRating
              : p.user!.singlesRating,
          queuedSinceMs: p.queuedSince.getTime(),
          gamesPlayed: p.gamesPlayed,
        })),
      candidateWindow,
    );

    const history = this.buildHistory(recentMatches);
    const assignment =
      matchType === MatchType.DOUBLES
        ? findBestDoublesMatch(candidates, history, Date.now())
        : findBestSinglesMatch(candidates, history, Date.now());

    const assignedUserIds = [...assignment.team1, ...assignment.team2].map((p) => p.userId);

    const match = await this.prisma.$transaction(async (tx) => {
      const created = await tx.match.create({
        data: {
          roomId,
          matchType,
          format: MatchFormat.SINGLE_SET_21,
          status: MatchStatus.UP_NEXT,
          players: {
            create: [
              ...assignment.team1.map((p) => ({
                userId: p.userId,
                participantId: participantByUserId.get(p.userId)!.id,
                ratingBefore: p.rating,
                team: 1,
              })),
              ...assignment.team2.map((p) => ({
                userId: p.userId,
                participantId: participantByUserId.get(p.userId)!.id,
                ratingBefore: p.rating,
                team: 2,
              })),
            ],
          },
        },
        include: { players: true },
      });

      await tx.roomParticipant.updateMany({
        where: { roomId, userId: { in: assignedUserIds } },
        data: { queueStatus: ParticipantQueueStatus.ON_DECK },
      });

      return created;
    });

    await this.broadcastSnapshot(roomId);
    return match;
  }

  async overrideUpNext(
    roomId: string,
    matchId: string,
    supabaseAuthId: string,
    dto: OverrideUpNextDto,
  ) {
    await this.requireQm(roomId, supabaseAuthId);

    const [match, room] = await Promise.all([
      this.prisma.match.findFirst({
        where: { id: matchId, roomId, status: MatchStatus.UP_NEXT },
        include: { players: true },
      }),
      this.prisma.room.findUnique({ where: { id: roomId }, select: { clubId: true } }),
    ]);
    if (!match) throw new NotFoundException("UP_NEXT match not found");

    const newIds = [...dto.team1UserIds, ...dto.team2UserIds];
    if (new Set(newIds).size !== newIds.length) {
      throw new BadRequestException("Players in a match must be distinct");
    }
    if (dto.team1UserIds.length !== dto.team2UserIds.length) {
      throw new BadRequestException("Both teams must have the same number of players");
    }

    const participants = await this.prisma.roomParticipant.findMany({
      where: { roomId, userId: { in: newIds } },
      include: { user: { select: { singlesRating: true, doublesRating: true } } },
    });
    if (participants.length !== newIds.length) {
      throw new BadRequestException("All selected players must be participants in this room");
    }

    const nextType =
      dto.matchType ?? (dto.team1UserIds.length === 2 ? MatchType.DOUBLES : MatchType.SINGLES);
    const participantByUserId = new Map(participants.map((p) => [p.userId, p]));
    const oldIds = match.players.map((p) => p.userId).filter((id): id is string => id !== null);
    const removedIds = oldIds.filter((id) => !newIds.includes(id));

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.matchPlayer.deleteMany({ where: { matchId } });
      await tx.matchPlayer.createMany({
        data: [
          ...dto.team1UserIds.map((userId) => {
            const p = participantByUserId.get(userId)!;
            return {
              matchId,
              userId,
              participantId: p.id,
              ratingBefore: room?.clubId
                ? p.effectiveRating
                : nextType === MatchType.DOUBLES
                  ? p.user!.doublesRating
                  : p.user!.singlesRating,
              team: 1,
            };
          }),
          ...dto.team2UserIds.map((userId) => {
            const p = participantByUserId.get(userId)!;
            return {
              matchId,
              userId,
              participantId: p.id,
              ratingBefore: room?.clubId
                ? p.effectiveRating
                : nextType === MatchType.DOUBLES
                  ? p.user!.doublesRating
                  : p.user!.singlesRating,
              team: 2,
            };
          }),
        ],
      });

      if (removedIds.length > 0) {
        await tx.roomParticipant.updateMany({
          where: { roomId, userId: { in: removedIds } },
          data: { queueStatus: ParticipantQueueStatus.WAITING },
        });
      }

      await tx.roomParticipant.updateMany({
        where: { roomId, userId: { in: newIds } },
        data: { queueStatus: ParticipantQueueStatus.ON_DECK },
      });

      return tx.match.update({
        where: { id: matchId },
        data: { isQmOverridden: true, matchType: nextType },
        include: { players: true },
      });
    });

    await this.broadcastSnapshot(roomId);
    return updated;
  }

  async cancelUpNext(roomId: string, matchId: string, supabaseAuthId: string) {
    await this.requireQm(roomId, supabaseAuthId);

    const match = await this.prisma.match.findFirst({
      where: { id: matchId, roomId, status: MatchStatus.UP_NEXT },
      include: { players: true },
    });
    if (!match) throw new NotFoundException("UP_NEXT match not found");

    const playerIds = match.players.map((p) => p.userId).filter((id): id is string => id !== null);
    await this.prisma.$transaction(async (tx) => {
      await tx.match.delete({ where: { id: matchId } });
      if (playerIds.length > 0) {
        await tx.roomParticipant.updateMany({
          where: { roomId, userId: { in: playerIds } },
          data: { queueStatus: ParticipantQueueStatus.WAITING },
        });
      }
    });

    await this.broadcastSnapshot(roomId);
    return { deleted: true, matchId };
  }

  private async broadcastSnapshot(roomId: string) {
    const snapshot = await this.roomsService.getRoomSnapshot(roomId);
    this.roomsGateway.emitRoomSnapshot(roomId, snapshot);
  }

  private buildHistory(
    matches: { players: { userId: string | null; team: number }[] }[],
  ): RecentMatchHistory {
    const partnerCounts = new Map<string, number>();
    const opponentCounts = new Map<string, number>();

    for (const match of matches) {
      const team1 = match.players
        .filter((p) => p.team === 1 && p.userId !== null)
        .map((p) => p.userId!);
      const team2 = match.players
        .filter((p) => p.team === 2 && p.userId !== null)
        .map((p) => p.userId!);

      for (const team of [team1, team2]) {
        if (team.length === 2) {
          const key = pairKey(team[0]!, team[1]!);
          partnerCounts.set(key, (partnerCounts.get(key) ?? 0) + 1);
        }
      }
      for (const a of team1) {
        for (const b of team2) {
          const key = pairKey(a, b);
          opponentCounts.set(key, (opponentCounts.get(key) ?? 0) + 1);
        }
      }
    }

    return { partnerCounts, opponentCounts };
  }

  private async requireParticipant(roomId: string, supabaseAuthId: string) {
    const user = await this.prisma.user.findUnique({ where: { supabaseAuthId } });
    if (!user) throw new NotFoundException("User not found");
    const participant = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId: user.id } },
    });
    if (!participant) throw new ForbiddenException("Not a participant in this room");
    return participant;
  }

  private async requireQm(roomId: string, supabaseAuthId: string) {
    const participant = await this.requireParticipant(roomId, supabaseAuthId);
    if (
      participant.role !== ParticipantRole.HOST_QM &&
      participant.role !== ParticipantRole.CO_QM
    ) {
      throw new ForbiddenException("Only Queuemasters can manage the queue");
    }
    return participant;
  }
}
