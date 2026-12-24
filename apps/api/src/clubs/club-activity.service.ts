import { Injectable } from "@nestjs/common";
import { MatchStatus, RoomStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { requireClubAccess } from "./club-access.helper";

@Injectable()
export class ClubActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async getActivity(clubId: string, supabaseAuthId: string, rawLimit?: string) {
    await requireClubAccess(this.prisma, clubId, supabaseAuthId);
    const parsed = rawLimit ? Number(rawLimit) : 25;
    const limit = Number.isFinite(parsed) ? Math.max(1, Math.min(50, Math.floor(parsed))) : 25;

    const rooms = await this.prisma.room.findMany({
      where: { clubId },
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
        endedAt: true,
        _count: { select: { participants: true } },
        matches: {
          select: { id: true, status: true, startedAt: true, completedAt: true },
          orderBy: { startedAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const events: Array<{
      id: string;
      type: "SESSION_CREATED" | "SESSION_STARTED" | "SESSION_ENDED";
      roomId: string;
      roomName: string;
      occurredAt: string;
      summary: string;
      metadata: {
        roomStatus?: RoomStatus;
        completedMatches?: number;
        participantCount?: number;
      };
    }> = [];

    for (const room of rooms) {
      const completedMatches = room.matches.filter(
        (m) => m.status === MatchStatus.COMPLETED,
      ).length;
      const participantCount = room._count.participants;

      events.push({
        id: `created:${room.id}`,
        type: "SESSION_CREATED",
        roomId: room.id,
        roomName: room.name,
        occurredAt: room.createdAt.toISOString(),
        summary: `${room.name} was created`,
        metadata: { roomStatus: room.status, participantCount },
      });

      const startedAt = room.matches.find((m) => m.startedAt)?.startedAt;
      if (startedAt) {
        events.push({
          id: `started:${room.id}`,
          type: "SESSION_STARTED",
          roomId: room.id,
          roomName: room.name,
          occurredAt: startedAt.toISOString(),
          summary: `${room.name} started its first match`,
          metadata: { roomStatus: room.status, participantCount },
        });
      }

      if (room.status === RoomStatus.ENDED) {
        const lastCompleted = [...room.matches].reverse().find((m) => m.completedAt)?.completedAt;
        events.push({
          id: `ended:${room.id}`,
          type: "SESSION_ENDED",
          roomId: room.id,
          roomName: room.name,
          occurredAt: (room.endedAt ?? lastCompleted ?? room.createdAt).toISOString(),
          summary:
            completedMatches > 0
              ? `${room.name} ended after ${completedMatches} completed match${completedMatches === 1 ? "" : "es"}`
              : `${room.name} ended`,
          metadata: { roomStatus: room.status, completedMatches, participantCount },
        });
      }
    }

    return events
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
      .slice(0, limit);
  }
}
