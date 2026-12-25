import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PushPlatform } from "@prisma/client";
import type { DevicePushTokenView, RegisterPushTokenInput } from "@esmash/shared";
import { PrismaService } from "../prisma/prisma.service";

const MAX_TOKEN_LENGTH = 255;

function normalizeToken(token: unknown): string {
  if (typeof token !== "string") {
    throw new BadRequestException("token is required");
  }
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > MAX_TOKEN_LENGTH) {
    throw new BadRequestException("token must be a non-empty string up to 255 characters");
  }
  return trimmed;
}

function normalizePlatform(platform: unknown): PushPlatform {
  if (platform !== PushPlatform.IOS && platform !== PushPlatform.ANDROID) {
    throw new BadRequestException("platform must be IOS or ANDROID");
  }
  return platform;
}

function toView(row: {
  id: string;
  userId: string;
  token: string;
  platform: PushPlatform;
  updatedAt: Date;
}): DevicePushTokenView {
  return {
    id: row.id,
    userId: row.userId,
    token: row.token,
    platform: row.platform,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Registers and prunes Expo push tokens bound to authenticated Users. */
@Injectable()
export class PushTokensService {
  constructor(private readonly prisma: PrismaService) {}

  async register(
    supabaseAuthId: string,
    input: Partial<RegisterPushTokenInput>,
  ): Promise<DevicePushTokenView> {
    const token = normalizeToken(input.token);
    const platform = normalizePlatform(input.platform);
    const user = await this.requireUser(supabaseAuthId);

    const row = await this.prisma.devicePushToken.upsert({
      where: { token },
      create: { userId: user.id, token, platform },
      update: { userId: user.id, platform },
      select: { id: true, userId: true, token: true, platform: true, updatedAt: true },
    });
    return toView(row);
  }

  async unregister(
    supabaseAuthId: string,
    input: { token?: unknown },
  ): Promise<{ deleted: number }> {
    const token = normalizeToken(input.token);
    const user = await this.requireUser(supabaseAuthId);
    const result = await this.prisma.devicePushToken.deleteMany({
      where: { token, userId: user.id },
    });
    return { deleted: result.count };
  }

  async tokensForUser(userId: string): Promise<string[]> {
    const rows = await this.prisma.devicePushToken.findMany({
      where: { userId },
      select: { token: true },
    });
    return rows.map((row) => row.token);
  }

  async pruneTokens(tokens: string[]): Promise<number> {
    if (tokens.length === 0) return 0;
    const unique = Array.from(new Set(tokens));
    const result = await this.prisma.devicePushToken.deleteMany({
      where: { token: { in: unique } },
    });
    return result.count;
  }

  private async requireUser(supabaseAuthId: string): Promise<{ id: string }> {
    const user = await this.prisma.user.findUnique({
      where: { supabaseAuthId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException("User not onboarded");
    }
    return user;
  }
}
