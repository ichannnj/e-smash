import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { ClubMemberStatus, RoomVisibility } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { requireRoomUser } from "../rooms/room-snapshot.helper";

export async function requireClubAccess(
  prisma: PrismaService,
  clubId: string,
  supabaseAuthId: string,
) {
  const user = await requireRoomUser(prisma, supabaseAuthId);
  const club = await prisma.club.findUnique({
    where: { id: clubId },
    select: { id: true, name: true, visibility: true },
  });
  if (!club) {
    throw new NotFoundException("Club not found");
  }
  if (club.visibility === RoomVisibility.PRIVATE) {
    const member = await prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId, userId: user.id } },
      select: { status: true },
    });
    if (!member || member.status !== ClubMemberStatus.ACTIVE) {
      throw new ForbiddenException("This club is private");
    }
  }
  return { user, club };
}
