import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SupabaseAdminService } from "./supabase-admin.service";

const FRESH_AUTH_MAX_AGE_SECONDS = 300; // 5 minutes

@Injectable()
export class AccountDeletionService {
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

    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { supabaseAuthId } });
      if (!user) {
        throw new NotFoundException("User not onboarded");
      }

      // 1. Check sole Club OWNER blocker
      const ownedClubs = await tx.clubMember.findMany({
        where: { userId: user.id, role: "OWNER", status: "ACTIVE" },
        select: { clubId: true },
      });

      for (const { clubId } of ownedClubs) {
        const ownerCount = await tx.clubMember.count({
          where: { clubId, role: "OWNER", status: "ACTIVE" },
        });
        if (ownerCount <= 1) {
          throw new ConflictException("Transfer club ownership before deleting your account.");
        }
      }

      // 2. Check live/pending match blocker
      const activeMatchPlayer = await tx.matchPlayer.findFirst({
        where: {
          userId: user.id,
          match: { status: { in: ["LIVE", "PENDING_CONFIRM"] } },
        },
        select: { id: true },
      });
      if (activeMatchPlayer) {
        throw new ConflictException(
          "Finish or leave your active match before deleting your account.",
        );
      }

      // 3. Check active HOST_QM room blocker
      const activeHostRoom = await tx.roomParticipant.findFirst({
        where: {
          userId: user.id,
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

      // 4. Leave active clubs & rooms
      await tx.clubMember.updateMany({
        where: { userId: user.id, status: "ACTIVE" },
        data: { status: "LEFT" },
      });

      await tx.roomParticipant.updateMany({
        where: { userId: user.id, queueStatus: { not: "LEFT" } },
        data: { queueStatus: "LEFT" },
      });

      // 5. Remove device push tokens so deleted accounts stop receiving alerts
      await tx.devicePushToken.deleteMany({ where: { userId: user.id } });

      // 6. Anonymize User row to preserve Match / HeadToHead history and free @username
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

    await this.supabaseAdmin.deleteUser(supabaseAuthId);
    return { deleted: true };
  }
}
