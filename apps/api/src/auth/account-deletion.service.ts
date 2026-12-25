import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SupabaseAdminService } from "./supabase-admin.service";

const FRESH_AUTH_MAX_AGE_SECONDS = 300; // 5 minutes

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  async deleteAccount(supabaseAuthId: string, iat?: number): Promise<{ deleted: true }> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!iat || nowSeconds - iat > FRESH_AUTH_MAX_AGE_SECONDS) {
      throw new ForbiddenException({
        code: "reauthentication_required",
        message: "Please re-authenticate before deleting your account.",
      });
    }

    this.supabaseAdmin.assertConfigured();

    const user = await this.prisma.user.findUnique({ where: { supabaseAuthId } });
    if (!user) {
      throw new NotFoundException("User not onboarded");
    }

    await this.assertDeletionPreconditions(user.id);

    // Delete Supabase Auth Identity first so a failed Auth deletion never leaves a phantom login.
    await this.supabaseAdmin.deleteUser(supabaseAuthId);

    try {
      await this.prisma.$transaction(async (tx) => {
        // 1. Leave active clubs & rooms
        await tx.clubMember.updateMany({
          where: { userId: user.id, status: "ACTIVE" },
          data: { status: "LEFT" },
        });

        await tx.roomParticipant.updateMany({
          where: { userId: user.id, queueStatus: { not: "LEFT" } },
          data: { queueStatus: "LEFT" },
        });

        // 2. Remove device push tokens so deleted accounts stop receiving alerts
        await tx.devicePushToken.deleteMany({ where: { userId: user.id } });

        // 3. Anonymize User row to preserve Match / HeadToHead history and free @username
        await tx.user.update({
          where: { id: user.id },
          data: {
            displayName: "Deleted Player",
            username: `deleted_${user.id.replace(/-/g, "").slice(0, 12)}`,
            avatarUrl: null,
            supabaseAuthId: null,
            deletedAt: new Date(),
          },
        });
      });
    } catch (error) {
      this.logger.error(
        `DB anonymization failed after Supabase Auth deletion for userId=${user.id}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }

    return { deleted: true };
  }

  private async assertDeletionPreconditions(userId: string): Promise<void> {
    const ownedClubs = await this.prisma.clubMember.findMany({
      where: { userId, role: "OWNER", status: "ACTIVE" },
      select: { clubId: true },
    });

    for (const { clubId } of ownedClubs) {
      const ownerCount = await this.prisma.clubMember.count({
        where: { clubId, role: "OWNER", status: "ACTIVE" },
      });
      if (ownerCount <= 1) {
        throw new ConflictException("Transfer club ownership before deleting your account.");
      }
    }

    const activeMatchPlayer = await this.prisma.matchPlayer.findFirst({
      where: {
        userId,
        match: { status: { in: ["LIVE", "PENDING_CONFIRM"] } },
      },
      select: { id: true },
    });
    if (activeMatchPlayer) {
      throw new ConflictException(
        "Finish or leave your active match before deleting your account.",
      );
    }

    const activeHostRoom = await this.prisma.roomParticipant.findFirst({
      where: {
        userId,
        role: "HOST_QM",
        queueStatus: { not: "LEFT" },
        room: { status: { in: ["OPEN", "ACTIVE"] } },
      },
      select: { id: true },
    });
    if (activeHostRoom) {
      throw new ConflictException(
        "Close or transfer your active room before deleting your account.",
      );
    }
  }
}
