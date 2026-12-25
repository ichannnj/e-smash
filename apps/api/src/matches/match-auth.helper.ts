import { ForbiddenException } from "@nestjs/common";
import { ParticipantQueueStatus, ParticipantRole, Prisma, PrismaClient } from "@prisma/client";

type PrismaLike = PrismaClient | Prisma.TransactionClient;

export function isQmRole(role: ParticipantRole): boolean {
  return role === ParticipantRole.HOST_QM || role === ParticipantRole.CO_QM;
}

/** Authorizes `undoPoint` for LIVE or PENDING_CONFIRM matches. */
export function assertUndoAuthorized(params: {
  status: string;
  userId: string;
  umpireUserId: string | null;
  winningTeam: number | null;
  participantRole: ParticipantRole;
  players: Array<{ userId: string | null; team: number }>;
}): void {
  const { status, userId, umpireUserId, winningTeam, participantRole, players } = params;
  if (status === "LIVE") {
    if (umpireUserId !== userId && !isQmRole(participantRole)) {
      throw new ForbiddenException("Only the active umpire or a Queuemaster can undo points");
    }
    return;
  }
  const isPlaying = players.some((p) => p.userId === userId);
  const isNonPlayingQm = isQmRole(participantRole) && !isPlaying;
  const isLosingPlayer =
    winningTeam != null && players.some((p) => p.userId === userId && p.team !== winningTeam);
  if (umpireUserId !== userId && !isNonPlayingQm && !isLosingPlayer) {
    throw new ForbiddenException(
      "Only the umpire, a non-playing Queuemaster, or a losing-team player can dispute or undo",
    );
  }
}

/** Ensures the user is an active (non-LEFT) participant of the given room. */
export async function requireActiveRoomParticipant(
  prisma: PrismaLike,
  roomId: string,
  userId: string,
) {
  const participant = await prisma.roomParticipant.findUnique({
    where: { roomId_userId: { roomId, userId } },
  });
  if (!participant || participant.queueStatus === ParticipantQueueStatus.LEFT) {
    throw new ForbiddenException("Active room participation is required");
  }
  return participant;
}
