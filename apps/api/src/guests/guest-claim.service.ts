import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ClubMemberStatus, ClubRole, RoomVisibility } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";
import { getIsoWeekKey, upsertHeadToHeadPairs } from "../stats/head-to-head.helper";
import { computeTeamEloDeltas } from "../stats/rating";

@Injectable()
export class GuestClaimService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async claimGuest(supabaseAuthId: string, rawGuestClaimCode: string) {
    const guestClaimCode = rawGuestClaimCode?.trim().toUpperCase();
    if (!guestClaimCode) {
      throw new BadRequestException("guestClaimCode is required");
    }

    const user = await this.prisma.user.findUnique({ where: { supabaseAuthId } });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      const participant = await tx.roomParticipant.findUnique({
        where: { guestClaimCode },
        include: {
          room: {
            select: {
              id: true,
              clubId: true,
              isRanked: true,
              preferredType: true,
              club: { select: { visibility: true } },
            },
          },
        },
      });
      if (!participant) {
        throw new NotFoundException("Invalid guest claim code");
      }
      if (participant.userId !== null) {
        throw new ConflictException("Guest profile already claimed");
      }

      if (participant.room.clubId && participant.room.club?.visibility === RoomVisibility.PRIVATE) {
        const clubMember = await tx.clubMember.findUnique({
          where: { clubId_userId: { clubId: participant.room.clubId, userId: user.id } },
        });
        if (!clubMember || clubMember.status !== ClubMemberStatus.ACTIVE) {
          throw new ForbiddenException(
            "This guest belongs to a private club. Join the club with an invite code first.",
          );
        }
      }

      const existing = await tx.roomParticipant.findUnique({
        where: { roomId_userId: { roomId: participant.roomId, userId: user.id } },
      });
      if (existing) {
        throw new ConflictException("User already has a participant record in this room");
      }

      const claimed = await tx.roomParticipant.updateMany({
        where: { id: participant.id, userId: null, guestClaimCode },
        data: { userId: user.id, guestClaimCode: null },
      });
      if (claimed.count === 0) {
        throw new ConflictException("Guest profile already claimed");
      }

      await tx.matchPlayer.updateMany({
        where: { participantId: participant.id, userId: null },
        data: { userId: user.id },
      });

      const matches = await tx.match.findMany({
        where: {
          roomId: participant.roomId,
          status: "COMPLETED",
          players: { some: { participantId: participant.id } },
        },
        include: { players: true },
        orderBy: [{ completedAt: "asc" }, { createdAt: "asc" }],
      });
      const statsMatches = matches.filter((m) => m.winningTeam === 1 || m.winningTeam === 2);

      let clubSingles = user.singlesRating;
      let clubDoubles = user.doublesRating;
      let clubGames = 0;
      let clubWins = 0;
      let clubLosses = 0;
      let clubMemberId: string | null = null;
      let clubHeadToHeads = 0;

      if (participant.room.clubId) {
        const clubId = participant.room.clubId;
        const existingMember = await tx.clubMember.findUnique({
          where: { clubId_userId: { clubId, userId: user.id } },
        });
        if (existingMember) {
          clubMemberId = existingMember.id;
          clubSingles = existingMember.clubSinglesRating;
          clubDoubles = existingMember.clubDoublesRating;
          clubGames = existingMember.gamesPlayed;
          clubWins = existingMember.wins;
          clubLosses = existingMember.losses;
          if (existingMember.status === ClubMemberStatus.LEFT) {
            await tx.clubMember.update({
              where: { id: existingMember.id },
              data: { status: ClubMemberStatus.ACTIVE },
            });
          }
        } else {
          const created = await tx.clubMember.create({
            data: {
              clubId,
              userId: user.id,
              role: ClubRole.MEMBER,
              status: ClubMemberStatus.ACTIVE,
              clubSinglesRating: user.singlesRating,
              clubDoublesRating: user.doublesRating,
            },
          });
          clubMemberId = created.id;
        }

        for (const match of statsMatches) {
          const mine = match.players.find((p) => p.participantId === participant.id);
          if (!mine) continue;
          const team1 = match.players.filter((p) => p.team === 1);
          const team2 = match.players.filter((p) => p.team === 2);
          const { team1Delta, team2Delta } = computeTeamEloDeltas(
            team1.map((p) => p.ratingBefore),
            team2.map((p) => p.ratingBefore),
            match.winningTeam as 1 | 2,
          );
          const delta = mine.team === 1 ? team1Delta : team2Delta;
          const isSingles = match.matchType === "SINGLES";
          const current = isSingles ? clubSingles : clubDoubles;
          const ratingAfter = Math.max(100, current + delta);
          if (isSingles) clubSingles = ratingAfter;
          else clubDoubles = ratingAfter;
          clubGames += 1;
          if (mine.team === match.winningTeam) clubWins += 1;
          else clubLosses += 1;

          await tx.matchPlayer.update({
            where: { id: mine.id },
            data: { ratingAfter, ratingDelta: ratingAfter - current },
          });
          clubHeadToHeads += await upsertHeadToHeadPairs(tx, {
            matchId: match.id,
            matchType: match.matchType,
            winningTeam: match.winningTeam,
            team1,
            team2,
            clubId,
            now: match.completedAt ?? new Date(),
            onlyInvolvingUserId: user.id,
          });
        }

        await tx.clubMember.update({
          where: { id: clubMemberId! },
          data: {
            clubSinglesRating: clubSingles,
            clubDoublesRating: clubDoubles,
            gamesPlayed: clubGames,
            wins: clubWins,
            losses: clubLosses,
            status: ClubMemberStatus.ACTIVE,
          },
        });
      }

      let globalSingles = user.singlesRating;
      let globalDoubles = user.doublesRating;
      let globalHeadToHeads = 0;
      const weeklyWins = new Map<string, number>();

      if (participant.room.isRanked) {
        for (const match of statsMatches) {
          const mine = match.players.find((p) => p.participantId === participant.id);
          if (!mine) continue;
          const team1 = match.players.filter((p) => p.team === 1);
          const team2 = match.players.filter((p) => p.team === 2);
          const { team1Delta, team2Delta } = computeTeamEloDeltas(
            team1.map((p) => p.ratingBefore),
            team2.map((p) => p.ratingBefore),
            match.winningTeam as 1 | 2,
          );
          const delta = mine.team === 1 ? team1Delta : team2Delta;
          const isSingles = match.matchType === "SINGLES";
          const current = isSingles ? globalSingles : globalDoubles;
          const ratingAfter = Math.max(100, current + delta);
          if (isSingles) globalSingles = ratingAfter;
          else globalDoubles = ratingAfter;

          if (!participant.room.clubId) {
            await tx.matchPlayer.update({
              where: { id: mine.id },
              data: { ratingAfter, ratingDelta: ratingAfter - current },
            });
          }

          globalHeadToHeads += await upsertHeadToHeadPairs(tx, {
            matchId: match.id,
            matchType: match.matchType,
            winningTeam: match.winningTeam,
            team1,
            team2,
            clubId: null,
            now: match.completedAt ?? new Date(),
            onlyInvolvingUserId: user.id,
          });

          if (mine.team === match.winningTeam) {
            const weekKey = getIsoWeekKey(match.completedAt ?? new Date());
            weeklyWins.set(weekKey, (weeklyWins.get(weekKey) ?? 0) + 1);
          }
        }

        await tx.user.update({
          where: { id: user.id },
          data: { singlesRating: globalSingles, doublesRating: globalDoubles },
        });
      }

      const preferredSingles = participant.room.preferredType === "SINGLES";
      const effectiveRating = participant.room.clubId
        ? preferredSingles
          ? clubSingles
          : clubDoubles
        : participant.room.isRanked
          ? preferredSingles
            ? globalSingles
            : globalDoubles
          : participant.effectiveRating;

      const updated = await tx.roomParticipant.update({
        where: { id: participant.id },
        data: { effectiveRating },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              singlesRating: true,
              doublesRating: true,
            },
          },
        },
      });

      return {
        participant: updated,
        summary: {
          matchesBackfilled: matches.length,
          clubMemberId,
          clubHeadToHeads,
          globalHeadToHeads,
          weeklyWins: [...weeklyWins.values()].reduce((a, b) => a + b, 0),
        },
        weeklyWins: [...weeklyWins.entries()],
      };
    });

    if (outcome.weeklyWins.length > 0) {
      const pipeline = this.redis.getClient().pipeline();
      for (const [weekKey, wins] of outcome.weeklyWins) {
        pipeline.zincrby(`leaderboard:weekly:${weekKey}`, wins, user.id);
      }
      await pipeline.exec();
    }

    return {
      participant: outcome.participant,
      summary: outcome.summary,
    };
  }
}
