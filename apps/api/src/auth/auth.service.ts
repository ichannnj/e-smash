import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac } from "crypto";
import { Prisma, SkillTier } from "@prisma/client";
import { GuestClaimService } from "../guests/guest-claim.service";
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
    private readonly guestClaimService: GuestClaimService,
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

    const secret = this.config.get<string>("SUPABASE_JWT_SECRET")?.trim();
    if (!secret) {
      throw new ServiceUnavailableException(
        "SUPABASE_JWT_SECRET is required to issue development tokens",
      );
    }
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
    const existing = await this.prisma.user.findUnique({ where: { supabaseAuthId } });
    if (existing) {
      return existing;
    }

    const seedRating = SKILL_TIER_SEED_RATING[dto.skillTier];

    try {
      return await this.prisma.user.create({
        data: {
          supabaseAuthId,
          username: dto.username,
          displayName: dto.displayName,
          skillTier: dto.skillTier,
          avatarUrl: dto.avatarUrl ?? null,
          singlesRating: seedRating,
          doublesRating: seedRating,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        // A concurrent onboarding request may have created this same user first.
        const racedUser = await this.prisma.user.findUnique({ where: { supabaseAuthId } });
        if (racedUser) {
          return racedUser;
        }
        throw new ConflictException("Username is already taken");
      }
      throw error;
    }
  }

  async claimGuest(supabaseAuthId: string, guestClaimCode: string) {
    return this.guestClaimService.claimGuest(supabaseAuthId, guestClaimCode);
  }
}
