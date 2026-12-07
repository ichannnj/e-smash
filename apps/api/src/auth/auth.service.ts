import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac } from "crypto";
import { SkillTier } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface OnboardUserDto {
  username: string;
  displayName: string;
  skillTier: SkillTier;
  avatarUrl?: string;
}

export interface DevTokenDto {
  supabaseAuthId: string;
  email?: string;
  username?: string;
  displayName?: string;
  skillTier?: SkillTier;
}

const SKILL_TIER_SEED_RATING: Record<SkillTier, number> = {
  BEGINNER: 1000,
  INTERMEDIATE: 1200,
  ADVANCED: 1450,
  PRO: 1700,
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async issueDevToken(dto: DevTokenDto): Promise<{ accessToken: string }> {
    const nodeEnv = this.config.get<string>("NODE_ENV") ?? process.env.NODE_ENV;
    if (nodeEnv !== "development") {
      throw new ForbiddenException("Dev token endpoint is only available in development");
    }

    if (dto.username && dto.displayName) {
      await this.onboardUser(dto.supabaseAuthId, {
        username: dto.username,
        displayName: dto.displayName,
        skillTier: dto.skillTier ?? SkillTier.INTERMEDIATE,
      });
    }

    const secret = this.config.get<string>("SUPABASE_JWT_SECRET") ?? "dev-jwt-secret";
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        sub: dto.supabaseAuthId,
        email: dto.email ?? `${dto.supabaseAuthId}@esmash.local`,
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24,
      }),
    ).toString("base64url");
    const signature = createHmac("sha256", secret)
      .update(`${header}.${payload}`)
      .digest("base64url");

    return { accessToken: `${header}.${payload}.${signature}` };
  }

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
