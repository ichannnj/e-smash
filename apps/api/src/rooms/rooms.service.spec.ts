jest.mock("./rooms.gateway", () => ({
  RoomsGateway: jest.fn(),
}));

import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { ParticipantRole, RoomStatus } from "@prisma/client";
import { RoomsService } from "./rooms.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { RoomsGateway } from "./rooms.gateway";

describe("RoomsService", () => {
  let service: RoomsService;
  let prisma: {
    user: { findUnique: jest.Mock };
    room: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    court: { count: jest.Mock; create: jest.Mock };
    roomParticipant: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let gateway: { emitRoomSnapshot: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn() },
      room: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      court: { count: jest.fn(), create: jest.fn() },
      roomParticipant: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };
    gateway = { emitRoomSnapshot: jest.fn() };
    service = new RoomsService(
      prisma as unknown as PrismaService,
      gateway as unknown as RoomsGateway,
    );
  });

  describe("createRoom", () => {
    it("creates a room with 6-char joinCode, courts, and HOST participant", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "user-1",
        singlesRating: 1300,
        doublesRating: 1350,
      });
      prisma.room.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
        id: "room-1",
        name: "Friday Smash",
        joinCode: "ABC234",
        status: RoomStatus.OPEN,
        hostUserId: "user-1",
        courts: [{ id: "c1", label: "Court 1", sortOrder: 1 }],
        participants: [
          {
            id: "p1",
            userId: "user-1",
            role: ParticipantRole.HOST_QM,
            effectiveRating: 1350,
          },
        ],
      });
      prisma.room.create.mockResolvedValue({ id: "room-1" });

      const result = await service.createRoom("user-1", {
        name: "Friday Smash",
        courtCount: 2,
      });

      expect(prisma.room.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: "Friday Smash",
            hostUserId: "user-1",
            code: expect.stringMatching(/^[A-Z2-9]{6}$/),
          }),
        }),
      );
      expect(result.id).toBe("room-1");
    });

    it("throws BadRequestException if courtCount < 1", async () => {
      await expect(service.createRoom("user-1", { name: "Bad", courtCount: 0 })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe("joinRoom", () => {
    it("throws NotFoundException when joinCode does not exist", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "user-2",
        singlesRating: 1200,
        doublesRating: 1200,
      });
      prisma.room.findUnique.mockResolvedValue(null);
      await expect(service.joinRoom("user-2", { joinCode: "XXXXXX" })).rejects.toThrow(
        NotFoundException,
      );
    });

    it("adds a new PLAYER participant and emits room snapshot", async () => {
      prisma.room.findUnique
        .mockResolvedValueOnce({
          id: "room-1",
          status: RoomStatus.OPEN,
        })
        .mockResolvedValueOnce({
          id: "room-1",
          courts: [],
          participants: [],
        });
      prisma.roomParticipant.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue({
        id: "user-2",
        singlesRating: 1200,
        doublesRating: 1200,
      });
      prisma.roomParticipant.create.mockResolvedValue({
        id: "p2",
        role: ParticipantRole.PLAYER,
      });

      await service.joinRoom("user-2", { joinCode: "abc234" });

      expect(prisma.roomParticipant.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            roomId: "room-1",
            userId: "user-2",
            role: ParticipantRole.PLAYER,
            effectiveRating: 1200,
          }),
        }),
      );
      expect(gateway.emitRoomSnapshot).toHaveBeenCalledWith("room-1", expect.any(Object));
    });
  });

  describe("delegateRole", () => {
    it("throws ForbiddenException if requester is not HOST", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-2" });
      prisma.roomParticipant.findUnique.mockResolvedValue({
        id: "p2",
        role: ParticipantRole.PLAYER,
      });

      await expect(
        service.delegateRole("room-1", "user-2", "p3", ParticipantRole.CO_QM),
      ).rejects.toThrow(ForbiddenException);
    });

    it("allows HOST to promote a participant to CO_QM and emits snapshot", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1" });
      prisma.roomParticipant.findUnique
        .mockResolvedValueOnce({ id: "p1", role: ParticipantRole.HOST_QM })
        .mockResolvedValueOnce({
          id: "p2",
          roomId: "room-1",
          role: ParticipantRole.PLAYER,
        });
      prisma.roomParticipant.update.mockResolvedValue({
        id: "p2",
        role: ParticipantRole.CO_QM,
      });
      prisma.room.findUnique.mockResolvedValue({
        id: "room-1",
        courts: [],
        participants: [],
      });

      await service.delegateRole("room-1", "user-1", "p2", ParticipantRole.CO_QM);

      expect(prisma.roomParticipant.update).toHaveBeenCalledWith({
        where: { id: "p2" },
        data: { role: ParticipantRole.CO_QM },
      });
      expect(gateway.emitRoomSnapshot).toHaveBeenCalledWith("room-1", expect.any(Object));
    });
  });
});
