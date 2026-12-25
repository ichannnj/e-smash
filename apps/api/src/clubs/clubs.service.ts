import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  ClubMemberStatus,
  ClubRole,
  ParticipantQueueStatus,
  RoomStatus,
  RoomVisibility,
} from "@prisma/client";
import { randomInt } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { requireRoomUser } from "../rooms/room-snapshot.helper";

const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface CreateClubInput {
  name: string;
  description?: string;
  visibility?: RoomVisibility;
  allowMembersToHost?: boolean;
}

export interface JoinClubInput {
  inviteCode: string;
}

export interface UpdateClubMemberRoleInput {
  role: ClubRole;
}

@Injectable()
export class ClubsService {
  constructor(private readonly prisma: PrismaService) {}

  async listClubs(supabaseAuthId: string) {
    const user = await requireRoomUser(this.prisma, supabaseAuthId);

    const myMemberships = await this.prisma.clubMember.findMany({
      where: { userId: user.id, status: ClubMemberStatus.ACTIVE },
      include: {
        club: {
          include: {
            _count: {
              select: {
                members: { where: { status: ClubMemberStatus.ACTIVE } },
                rooms: { where: { status: { in: [RoomStatus.OPEN, RoomStatus.ACTIVE] } } },
              },
            },
          },
        },
      },
      orderBy: { club: { createdAt: "desc" } },
    });

    const myClubIds = myMemberships.map((m) => m.clubId);

    const discoverClubs = await this.prisma.club.findMany({
      where: {
        visibility: RoomVisibility.PUBLIC,
        id: { notIn: myClubIds },
      },
      include: {
        _count: {
          select: {
            members: { where: { status: ClubMemberStatus.ACTIVE } },
            rooms: { where: { status: { in: [RoomStatus.OPEN, RoomStatus.ACTIVE] } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    });

    return {
      myClubs: myMemberships.map((m) => ({
        ...m.club,
        myRole: m.role,
      })),
      discoverClubs,
    };
  }

  async createClub(supabaseAuthId: string, input: CreateClubInput) {
    const name = input.name?.trim();
    if (!name || name.length < 2) {
      throw new BadRequestException("Club name must be at least 2 characters");
    }

    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    const inviteCode = await this.generateUniqueInviteCode();

    return this.prisma.club.create({
      data: {
        name,
        description: input.description?.trim() || null,
        visibility: input.visibility ?? RoomVisibility.PUBLIC,
        allowMembersToHost: input.allowMembersToHost ?? false,
        inviteCode,
        createdByUserId: user.id,
        members: {
          create: {
            userId: user.id,
            role: ClubRole.OWNER,
            status: ClubMemberStatus.ACTIVE,
            clubSinglesRating: user.singlesRating,
            clubDoublesRating: user.doublesRating,
          },
        },
      },
      include: {
        _count: {
          select: {
            members: { where: { status: ClubMemberStatus.ACTIVE } },
            rooms: true,
          },
        },
      },
    });
  }

  async joinClubByInviteCode(supabaseAuthId: string, input: JoinClubInput) {
    const normalizedCode = input.inviteCode?.trim().toUpperCase();
    if (!normalizedCode) {
      throw new BadRequestException("inviteCode is required");
    }

    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    const club = await this.prisma.club.findUnique({
      where: { inviteCode: normalizedCode },
    });
    if (!club) {
      throw new NotFoundException("Club not found");
    }

    const existing = await this.prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId: club.id, userId: user.id } },
    });

    if (!existing) {
      await this.prisma.clubMember.create({
        data: {
          clubId: club.id,
          userId: user.id,
          role: ClubRole.MEMBER,
          status: ClubMemberStatus.ACTIVE,
          clubSinglesRating: user.singlesRating,
          clubDoublesRating: user.doublesRating,
        },
      });
    } else if (existing.status === ClubMemberStatus.LEFT) {
      await this.prisma.clubMember.update({
        where: { id: existing.id },
        data: {
          status: ClubMemberStatus.ACTIVE,
          role: ClubRole.MEMBER,
        },
      });
    }

    return this.getClubDetail(club.id, supabaseAuthId);
  }

  async getClubDetail(clubId: string, supabaseAuthId: string) {
    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    const club = await this.prisma.club.findUnique({
      where: { id: clubId },
      include: {
        members: {
          where: { status: ClubMemberStatus.ACTIVE },
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                skillTier: true,
                singlesRating: true,
                doublesRating: true,
              },
            },
          },
          orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
        },
        rooms: {
          include: {
            _count: { select: { courts: true, participants: true } },
            participants: {
              where: {
                userId: user.id,
                queueStatus: { not: ParticipantQueueStatus.LEFT },
              },
              select: { id: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        },
      },
    });

    if (!club) {
      throw new NotFoundException("Club not found");
    }

    const myMembership = club.members.find((m) => m.userId === user.id) ?? null;
    if (club.visibility === RoomVisibility.PRIVATE && !myMembership) {
      throw new ForbiddenException("This club is private");
    }

    const isClubAdmin =
      myMembership?.role === ClubRole.OWNER || myMembership?.role === ClubRole.ADMIN;
    const isActiveMember = myMembership !== null;

    const visibleRooms = club.rooms
      .filter((r) => {
        if (r.visibility !== RoomVisibility.PRIVATE) return true;
        return isClubAdmin || r.participants.length > 0;
      })
      .map(({ participants, code, ...room }) => ({
        ...room,
        ...(isActiveMember || participants.length > 0 ? { code } : {}),
      }));

    const activeSessions = visibleRooms.filter(
      (r) => r.status === RoomStatus.OPEN || r.status === RoomStatus.ACTIVE,
    );
    const pastSessions = visibleRooms.filter((r) => r.status === RoomStatus.ENDED);

    return {
      ...club,
      rooms: visibleRooms,
      myMembership,
      activeSessions,
      pastSessions,
    };
  }

  async leaveClub(clubId: string, supabaseAuthId: string) {
    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    const membership = await this.prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId, userId: user.id } },
    });

    if (!membership || membership.status === ClubMemberStatus.LEFT) {
      throw new NotFoundException("Active club membership not found");
    }

    if (membership.role === ClubRole.OWNER) {
      const otherOwners = await this.prisma.clubMember.count({
        where: {
          clubId,
          role: ClubRole.OWNER,
          status: ClubMemberStatus.ACTIVE,
          id: { not: membership.id },
        },
      });
      if (otherOwners === 0) {
        throw new BadRequestException(
          "Sole owner cannot leave the club without transferring ownership",
        );
      }
    }

    return this.prisma.clubMember.update({
      where: { id: membership.id },
      data: { status: ClubMemberStatus.LEFT },
    });
  }

  async updateMemberRole(
    clubId: string,
    memberId: string,
    supabaseAuthId: string,
    input: UpdateClubMemberRoleInput,
  ) {
    const user = await requireRoomUser(this.prisma, supabaseAuthId);
    const caller = await this.prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId, userId: user.id } },
    });

    if (!caller || caller.status !== ClubMemberStatus.ACTIVE || caller.role !== ClubRole.OWNER) {
      throw new ForbiddenException("Only club owners can manage member roles");
    }

    const target = await this.prisma.clubMember.findUnique({
      where: { id: memberId },
    });

    if (!target || target.clubId !== clubId || target.status !== ClubMemberStatus.ACTIVE) {
      throw new NotFoundException("Active club member not found");
    }

    if (input.role === ClubRole.OWNER && target.id !== caller.id) {
      return this.prisma.$transaction(async (tx) => {
        await tx.clubMember.update({
          where: { id: caller.id },
          data: { role: ClubRole.ADMIN },
        });
        return tx.clubMember.update({
          where: { id: target.id },
          data: { role: ClubRole.OWNER },
        });
      });
    }

    return this.prisma.clubMember.update({
      where: { id: target.id },
      data: { role: input.role },
    });
  }

  private async generateUniqueInviteCode(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      let code = "";
      for (let i = 0; i < 6; i++) {
        code += INVITE_CODE_ALPHABET[randomInt(0, INVITE_CODE_ALPHABET.length)];
      }
      const existing = await this.prisma.club.findUnique({
        where: { inviteCode: code },
        select: { id: true },
      });
      if (!existing) {
        return code;
      }
    }
    throw new BadRequestException("Unable to allocate unique club invite code");
  }
}
