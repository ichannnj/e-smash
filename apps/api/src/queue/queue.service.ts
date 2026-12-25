import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MatchStatus, MatchType, ParticipantQueueStatus, ParticipantRole } from "@prisma/client";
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

    return {
      participants: participants.map(({ guestClaimCode: _guestClaimCode, ...safe }) => safe),
      upNextMatches,
    };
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

    const target = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId: targetUserId } },
    });
    if (!target) {
      throw new NotFoundException("Participant not found");
    }
    if (
      target.queueStatus !== ParticipantQueueStatus.WAITING &&
      target.queueStatus !== ParticipantQueueStatus.PAUSED
    ) {
      throw new ConflictException(
        "Cannot change bench status while player is ON_DECK, PLAYING, or LEFT",
      );
    }

    const updated = await this.prisma.roomParticipant.update({
      where: { id: target.id },
      data: {
        queueStatus:
          status === "BENCHED" ? ParticipantQueueStatus.PAUSED : ParticipantQueueStatus.WAITING,
        ...(status === "WAITING" && target.queueStatus === ParticipantQueueStatus.PAUSED
          ? { queuedSince: new Date() }
          : {}),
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

    const participantByKey = new Map(waiting.map((p) => [p.id, p]));
    const candidates: CandidatePlayer[] = selectCandidates(
      waiting.map((p) => ({
        userId: p.id,
        rating:
          room.clubId || !p.user
            ? p.effectiveRating
            : matchType === MatchType.DOUBLES
              ? p.user.doublesRating
              : p.user.singlesRating,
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

    const assignedParticipantIds = [...assignment.team1, ...assignment.team2].map((p) => p.userId);

    const match = await this.prisma.$transaction(async (tx) => {
      const created = await tx.match.create({
        data: {
          roomId,
          matchType,
          format: room.defaultFormat,
          status: MatchStatus.UP_NEXT,
          players: {
            create: [
              ...assignment.team1.map((p) => ({
                userId: participantByKey.get(p.userId)!.userId,
                participantId: p.userId,
                ratingBefore: p.rating,
                team: 1,
              })),
              ...assignment.team2.map((p) => ({
                userId: participantByKey.get(p.userId)!.userId,
                participantId: p.userId,
                ratingBefore: p.rating,
                team: 2,
              })),
            ],
          },
        },
        include: { players: true },
      });

      await tx.roomParticipant.updateMany({
        where: { roomId, id: { in: assignedParticipantIds } },
        data: { queueStatus: ParticipantQueueStatus.ON_DECK },
      });

      return created;
    });

    await this.broadcastSnapshot(roomId);
    return match;
  }

  async manualUpNext(
    roomId: string,
    actorAuthId: string,
    input: {
      matchType: MatchType;
      team1ParticipantIds: string[];
      team2ParticipantIds: string[];
    },
  ) {
    await this.requireQm(roomId, actorAuthId);
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundException("Room not found");
    }

    const expectedPerTeam = input.matchType === MatchType.DOUBLES ? 2 : 1;
    if (
      input.team1ParticipantIds.length !== expectedPerTeam ||
      input.team2ParticipantIds.length !== expectedPerTeam
    ) {
      throw new BadRequestException(
        `${input.matchType} requires ${expectedPerTeam} player(s) per team`,
      );
    }

    const allIds = [...input.team1ParticipantIds, ...input.team2ParticipantIds];
    if (new Set(allIds).size !== allIds.length) {
      throw new BadRequestException("Players must be distinct across both teams");
    }

    const participants = await this.prisma.roomParticipant.findMany({
      where: {
        roomId,
        id: { in: allIds },
        queueStatus: ParticipantQueueStatus.WAITING,
      },
      include: { user: true },
    });

    if (participants.length !== allIds.length) {
      throw new BadRequestException("All selected players must be active in this room");
    }

    const byId = new Map(participants.map((p) => [p.id, p]));
    const ratingFor = (p: (typeof participants)[number]) =>
      p.user
        ? input.matchType === MatchType.DOUBLES
          ? p.user.doublesRating
          : p.user.singlesRating
        : 1200;

    const match = await this.prisma.$transaction(async (tx) => {
      const created = await tx.match.create({
        data: {
          roomId,
          matchType: input.matchType,
          format: room.defaultFormat,
          status: MatchStatus.UP_NEXT,
          players: {
            create: [
              ...input.team1ParticipantIds.map((pid) => {
                const p = byId.get(pid)!;
                return {
                  userId: p.userId,
                  participantId: p.id,
                  ratingBefore: ratingFor(p),
                  team: 1,
                };
              }),
              ...input.team2ParticipantIds.map((pid) => {
                const p = byId.get(pid)!;
                return {
                  userId: p.userId,
                  participantId: p.id,
                  ratingBefore: ratingFor(p),
                  team: 2,
                };
              }),
            ],
          },
        },
        include: {
          players: {
            include: {
              user: { select: { id: true, displayName: true, username: true } },
            },
          },
        },
      });

      await tx.roomParticipant.updateMany({
        where: { id: { in: allIds } },
        data: { queueStatus: ParticipantQueueStatus.ON_DECK },
      });

      return created;
    });

    const snapshot = await this.roomsService.getRoomSnapshot(roomId);
    this.roomsGateway.emitRoomSnapshot(roomId, snapshot);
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

    const useParticipantIds =
      (dto.team1ParticipantIds?.length ?? 0) > 0 || (dto.team2ParticipantIds?.length ?? 0) > 0;
    const team1Ids = useParticipantIds ? (dto.team1ParticipantIds ?? []) : (dto.team1UserIds ?? []);
    const team2Ids = useParticipantIds ? (dto.team2ParticipantIds ?? []) : (dto.team2UserIds ?? []);

    const newIds = [...team1Ids, ...team2Ids];
    if (newIds.length === 0 || new Set(newIds).size !== newIds.length) {
      throw new BadRequestException("Players in a match must be distinct");
    }
    if (team1Ids.length !== team2Ids.length) {
      throw new BadRequestException("Both teams must have the same number of players");
    }

    const participants = await this.prisma.roomParticipant.findMany({
      where: useParticipantIds
        ? { roomId, id: { in: newIds } }
        : { roomId, userId: { in: newIds } },
      include: { user: { select: { singlesRating: true, doublesRating: true } } },
    });
    if (participants.length !== newIds.length) {
      throw new BadRequestException("All selected players must be participants in this room");
    }

    const oldParticipantIds = match.players.map((p) => p.participantId);
    const oldParticipantSet = new Set(oldParticipantIds);
    for (const p of participants) {
      if (!oldParticipantSet.has(p.id) && p.queueStatus !== ParticipantQueueStatus.WAITING) {
        throw new ConflictException("Replacement players must be in WAITING status");
      }
    }

    const nextType =
      dto.matchType ?? (team1Ids.length === 2 ? MatchType.DOUBLES : MatchType.SINGLES);
    const participantByKey = new Map(
      participants.map((p) => [useParticipantIds ? p.id : p.userId!, p]),
    );
    const newParticipantIds = participants.map((p) => p.id);
    const removedParticipantIds = oldParticipantIds.filter((id) => !newParticipantIds.includes(id));
    const ratingFor = (p: (typeof participants)[number]) =>
      room?.clubId || !p.user
        ? p.effectiveRating
        : nextType === MatchType.DOUBLES
          ? p.user.doublesRating
          : p.user.singlesRating;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.matchPlayer.deleteMany({ where: { matchId } });
      await tx.matchPlayer.createMany({
        data: [
          ...team1Ids.map((key) => {
            const p = participantByKey.get(key)!;
            return {
              matchId,
              userId: p.userId,
              participantId: p.id,
              ratingBefore: ratingFor(p),
              team: 1,
            };
          }),
          ...team2Ids.map((key) => {
            const p = participantByKey.get(key)!;
            return {
              matchId,
              userId: p.userId,
              participantId: p.id,
              ratingBefore: ratingFor(p),
              team: 2,
            };
          }),
        ],
      });

      if (removedParticipantIds.length > 0) {
        await tx.roomParticipant.updateMany({
          where: {
            roomId,
            id: { in: removedParticipantIds },
            queueStatus: ParticipantQueueStatus.ON_DECK,
          },
          data: { queueStatus: ParticipantQueueStatus.WAITING },
        });
      }

      await tx.roomParticipant.updateMany({
        where: { roomId, id: { in: newParticipantIds } },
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

    const participantIds = match.players.map((p) => p.participantId);
    await this.prisma.$transaction(async (tx) => {
      await tx.match.delete({ where: { id: matchId } });
      if (participantIds.length > 0) {
        await tx.roomParticipant.updateMany({
          where: {
            roomId,
            id: { in: participantIds },
            queueStatus: ParticipantQueueStatus.ON_DECK,
          },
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
    matches: { players: { participantId: string; team: number }[] }[],
  ): RecentMatchHistory {
    const partnerCounts = new Map<string, number>();
    const opponentCounts = new Map<string, number>();

    for (const match of matches) {
      const team1 = match.players.filter((p) => p.team === 1).map((p) => p.participantId);
      const team2 = match.players.filter((p) => p.team === 2).map((p) => p.participantId);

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
    if (!participant || participant.queueStatus === ParticipantQueueStatus.LEFT) {
      throw new ForbiddenException("Active room participation is required");
    }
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
