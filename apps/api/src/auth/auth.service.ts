import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { SkillTier } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface OnboardUserDto {
  username: string;
  displayName: string;
  skillTier: SkillTier;
  avatarUrl?: string;
}

const SKILL_TIER_SEED_RATING: Record<SkillTier, number> = {
  BEGINNER: 1000,
  INTERMEDIATE: 1200,
  ADVANCED: 1450,
  PRO: 1700,
};

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(supabaseAuthId: string) {
    const user = await this.prisma.user.findUnique({
      where: { supabaseAuthId },
    });
    if (!user) {
      throw new NotFoundException("User not onboarded");
    }
    return user;
  }

  async onboardUser(supabaseAuthId: string, dto: OnboardUserDto) {
    const seedRating = SKILL_TIER_SEED_RATING[dto.skillTier];

    return this.prisma.user.upsert({
      where: { supabaseAuthId },
      update: {
        username: dto.username,
        displayName: dto.displayName,
        skillTier: dto.skillTier,
        avatarUrl: dto.avatarUrl ?? null,
      },
      create: {
        supabaseAuthId,
        username: dto.username,
        displayName: dto.displayName,
        skillTier: dto.skillTier,
        avatarUrl: dto.avatarUrl ?? null,
        singlesRating: seedRating,
        doublesRating: seedRating,
      },
    });
  }

  async claimGuest(supabaseAuthId: string, guestClaimCode: string) {
    const user = await this.getMe(supabaseAuthId);

    return this.prisma.$transaction(async (tx) => {
      const participant = await tx.roomParticipant.findUnique({
        where: { guestClaimCode },
      });

      if (!participant) {
        throw new NotFoundException("Invalid guest claim code");
      }
      if (participant.userId !== null) {
        throw new ConflictException("Guest profile already claimed");
      }

      return tx.roomParticipant.update({
        where: { id: participant.id },
        data: {
          userId: user.id,
          guestClaimCode: null,
          effectiveRating: user.doublesRating,
        },
      });
    });
  }
}
