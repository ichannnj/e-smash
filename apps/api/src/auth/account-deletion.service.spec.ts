import { ServiceUnavailableException } from "@nestjs/common";
import { AccountDeletionService } from "./account-deletion.service";
import type { SupabaseAdminService } from "./supabase-admin.service";
import type { PrismaService } from "../prisma/prisma.service";

describe("AccountDeletionService", () => {
  const nowIat = Math.floor(Date.now() / 1000);

  function makePrisma(user = { id: "user-1", supabaseAuthId: "supa-1" }) {
    const tx = {
      clubMember: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      roomParticipant: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      devicePushToken: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      user: { update: jest.fn().mockResolvedValue(user) },
    };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
      clubMember: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      matchPlayer: { findFirst: jest.fn().mockResolvedValue(null) },
      roomParticipant: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<void>) => fn(tx)),
      __tx: tx,
    };
    return prisma as unknown as PrismaService & { __tx: typeof tx };
  }

  it("fails fast with 503 and leaves DB intact when Supabase Admin is not configured", async () => {
    const prisma = makePrisma();
    const supabaseAdmin = {
      assertConfigured: jest.fn(() => {
        throw new ServiceUnavailableException("not configured");
      }),
      deleteUser: jest.fn(),
    } as unknown as SupabaseAdminService;

    const service = new AccountDeletionService(prisma, supabaseAdmin);
    await expect(service.deleteAccount("supa-1", nowIat)).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(supabaseAdmin.deleteUser).not.toHaveBeenCalled();
  });

  it("leaves DB intact when Supabase Admin deletion fails and succeeds on retry", async () => {
    const prisma = makePrisma();
    const deleteUser = jest
      .fn()
      .mockRejectedValueOnce(new ServiceUnavailableException("Supabase 500"))
      .mockResolvedValueOnce(undefined);
    const supabaseAdmin = {
      assertConfigured: jest.fn(),
      deleteUser,
    } as unknown as SupabaseAdminService;

    const service = new AccountDeletionService(prisma, supabaseAdmin);
    await expect(service.deleteAccount("supa-1", nowIat)).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();

    const result = await service.deleteAccount("supa-1", nowIat);
    expect(result).toEqual({ deleted: true });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          supabaseAuthId: null,
          displayName: "Deleted Player",
        }),
      }),
    );
  });
});
