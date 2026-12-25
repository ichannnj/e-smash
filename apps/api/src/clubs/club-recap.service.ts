import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ClubMemberStatus, ClubRole, ParticipantQueueStatus, RoomVisibility } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { requireClubAccess } from "./club-access.helper";

@Injectable()
export class ClubRecapService {
  constructor(private readonly prisma: PrismaService) {}

  async getRecap(clubId: string, roomId: string, supabaseAuthId: string) {
    const { user, club } = await requireClubAccess(this.prisma, clubId, supabaseAuthId);

    const [room, clubMember] = await Promise.all([
      this.prisma.room.findFirst({
        where: { id: roomId, clubId },
        include: {
          participants: {
            include: {
              user: { select: { id: true, displayName: true } },
            },
          },
          matches: {
            where: { status: "COMPLETED" },
            include: {
              players: {
                include: {
                  user: { select: { id: true, displayName: true } },
                  participant: { select: { guestName: true } },
                },
              },
            },
            orderBy: { completedAt: "asc" },
          },
        },
      }),
      this.prisma.clubMember.findUnique({
        where: { clubId_userId: { clubId, userId: user.id } },
        select: { role: true, status: true },
      }),
    ]);
    if (!room) {
      throw new NotFoundException("Room not found in this club");
    }

    const isActiveClubMember = clubMember?.status === ClubMemberStatus.ACTIVE;
    const isClubAdmin =
      isActiveClubMember &&
      (clubMember.role === ClubRole.OWNER || clubMember.role === ClubRole.ADMIN);
    const isRoomParticipant = room.participants.some(
      (p) => p.userId === user.id && p.queueStatus !== ParticipantQueueStatus.LEFT,
    );

    if (room.visibility === RoomVisibility.PRIVATE && !isClubAdmin && !isRoomParticipant) {
      throw new ForbiddenException("This room recap is private");
    }

    const nameByParticipant = new Map<string, string>();
    for (const p of room.participants) {
      nameByParticipant.set(p.id, p.user?.displayName ?? p.guestName ?? "Guest");
    }
    const playerName = (p: {
      participantId: string;
      user?: { displayName: string } | null;
      participant?: { guestName: string | null } | null;
    }) =>
      p.user?.displayName ??
      nameByParticipant.get(p.participantId) ??
      p.participant?.guestName ??
      "Guest";

    const topWinners = room.participants
      .filter((p) => p.gamesPlayed > 0)
      .sort((a, b) => {
        if (b.sessionWins !== a.sessionWins) return b.sessionWins - a.sessionWins;
        if (a.sessionLosses !== b.sessionLosses) return a.sessionLosses - b.sessionLosses;
        return b.gamesPlayed - a.gamesPlayed;
      })
      .slice(0, 5)
      .map((p) => ({
        participantId: p.id,
        userId: p.userId,
        displayName: p.user?.displayName ?? p.guestName ?? "Guest",
        isGuest: p.userId === null,
        wins: p.sessionWins,
        losses: p.sessionLosses,
        gamesPlayed: p.gamesPlayed,
      }));

    const moverMap = new Map<
      string,
      {
        participantId: string;
        userId: string | null;
        displayName: string;
        isGuest: boolean;
        delta: number;
        ratingAfter: number;
      }
    >();
    for (const match of room.matches) {
      for (const player of match.players) {
        if (player.ratingDelta === null || player.ratingAfter === null) continue;
        const existing = moverMap.get(player.participantId);
        const participant = room.participants.find((p) => p.id === player.participantId);
        const displayName = playerName(player);
        if (existing) {
          existing.delta += player.ratingDelta;
          existing.ratingAfter = player.ratingAfter;
        } else {
          moverMap.set(player.participantId, {
            participantId: player.participantId,
            userId: player.userId ?? participant?.userId ?? null,
            displayName,
            isGuest: (player.userId ?? participant?.userId ?? null) === null,
            delta: player.ratingDelta,
            ratingAfter: player.ratingAfter,
          });
        }
      }
    }
    const ratingMovers = [...moverMap.values()]
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 5);

    const notableUpsets = room.matches
      .filter((m) => m.winningTeam === 1 || m.winningTeam === 2)
      .map((match) => {
        const team1 = match.players.filter((p) => p.team === 1);
        const team2 = match.players.filter((p) => p.team === 2);
        if (team1.length === 0 || team2.length === 0) return null;
        const avg = (players: typeof team1) =>
          players.reduce((sum, p) => sum + p.ratingBefore, 0) / players.length;
        const avg1 = avg(team1);
        const avg2 = avg(team2);
        const winnerTeam = match.winningTeam as 1 | 2;
        const winnerAvg = winnerTeam === 1 ? avg1 : avg2;
        const loserAvg = winnerTeam === 1 ? avg2 : avg1;
        if (winnerAvg >= loserAvg) return null;
        const winners = (winnerTeam === 1 ? team1 : team2).map(playerName);
        const losers = (winnerTeam === 1 ? team2 : team1).map(playerName);
        return {
          matchId: match.id,
          matchType: match.matchType,
          ratingGap: Math.round(loserAvg - winnerAvg),
          winnerAvgRating: Math.round(winnerAvg),
          loserAvgRating: Math.round(loserAvg),
          winners,
          losers,
          completedAt: match.completedAt?.toISOString() ?? null,
        };
      })
      .filter((u): u is NonNullable<typeof u> => u !== null)
      .sort((a, b) => b.ratingGap - a.ratingGap)
      .slice(0, 5);

    const sessionDate = (room.endedAt ?? room.createdAt).toISOString().slice(0, 10);
    const lines: string[] = [
      `🏸 ${club.name} — ${room.name} (${sessionDate})`,
      `Matches: ${room.matches.length} · Players: ${room.participants.length}`,
    ];
    if (topWinners.length > 0) {
      lines.push(
        `🥇 Top winners: ${topWinners
          .slice(0, 3)
          .map((w) => `${w.displayName} (${w.wins}W-${w.losses}L)`)
          .join(", ")}`,
      );
    }
    if (ratingMovers.length > 0) {
      lines.push(
        `📈 Rating movers: ${ratingMovers
          .slice(0, 3)
          .map((m) => `${m.displayName} ${m.delta >= 0 ? "+" : ""}${m.delta}`)
          .join(", ")}`,
      );
    }
    if (notableUpsets.length > 0) {
      const upset = notableUpsets[0]!;
      lines.push(
        `🔥 Upset: ${upset.winners.join(" & ")} beat ${upset.losers.join(" & ")} (${upset.winnerAvgRating} vs ${upset.loserAvgRating})`,
      );
    }
    if (room.matches.length === 0) {
      lines.push("No completed matches in this session yet.");
    }

    return {
      room: {
        id: room.id,
        name: room.name,
        ...(isActiveClubMember || isRoomParticipant ? { code: room.code } : {}),
        status: room.status,
        createdAt: room.createdAt.toISOString(),
        endedAt: room.endedAt?.toISOString() ?? null,
        matchCount: room.matches.length,
        participantCount: room.participants.length,
      },
      topWinners,
      ratingMovers,
      notableUpsets,
      shareText: lines.join("\n"),
    };
  }
}
