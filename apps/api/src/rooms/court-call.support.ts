import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { ParticipantRole } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RedlockService } from "../redis/redlock.service";
import { fetchRoomSnapshot, requireRoomParticipant } from "./room-snapshot.helper";
import { RoomsGateway } from "./rooms.gateway";
import { COURT_LOCK_TTL_MS, courtLockKey } from "./court-call.helpers";

export async function requireQmMatch(
  prisma: PrismaService,
  matchId: string,
  supabaseAuthId: string,
) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true, roomId: true, courtId: true, status: true },
  });
  if (!match) throw new NotFoundException("Match not found");
  const participant = await requireRoomParticipant(prisma, match.roomId, supabaseAuthId);
  if (participant.role !== ParticipantRole.HOST_QM && participant.role !== ParticipantRole.CO_QM) {
    throw new ForbiddenException("Only Queuemasters can manage Court Calls");
  }
  return match;
}

export async function withCourtLock<T>(
  redlock: RedlockService,
  courtId: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  if (!courtId) return fn();
  const key = courtLockKey(courtId);
  const token = await redlock.acquireLock(key, COURT_LOCK_TTL_MS);
  if (!token) throw new ConflictException("Court is busy, please retry");
  try {
    return await fn();
  } finally {
    await redlock.releaseLock(key, token).catch(() => false);
  }
}

export async function loadCourtLabel(
  prisma: PrismaService,
  courtId: string | null,
): Promise<string> {
  if (!courtId) return "Court";
  const court = await prisma.court.findUnique({
    where: { id: courtId },
    select: { label: true },
  });
  return court?.label ?? "Court";
}

export async function emitRoomSnapshot(
  prisma: PrismaService,
  gateway: RoomsGateway,
  roomId: string,
) {
  const snapshot = await fetchRoomSnapshot(prisma, roomId);
  gateway.emitRoomSnapshot(roomId, snapshot);
  return snapshot;
}
