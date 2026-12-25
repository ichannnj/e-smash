import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { MatchStatus, MatchType, ParticipantQueueStatus } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { SupabaseJwtGuard } from "../src/auth/supabase-jwt.guard";
import { PrismaService } from "../src/prisma/prisma.service";

describe("Queue & Matchmaker (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let currentAuthId = "e2e-queue-qm";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(SupabaseJwtGuard)
      .useValue({
        canActivate: (context: {
          switchToHttp: () => { getRequest: () => { authUser?: unknown } };
        }) => {
          context.switchToHttp().getRequest().authUser = { supabaseAuthId: currentAuthId };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it("generates UP_NEXT doubles match, supports QM override, and cancels back to WAITING", async () => {
    const authIds = ["e2e-queue-qm", "e2e-queue-p2", "e2e-queue-p3", "e2e-queue-p4"];
    const users = await Promise.all(
      authIds.map((supabaseAuthId, idx) =>
        prisma.user.upsert({
          where: { supabaseAuthId },
          update: {},
          create: {
            supabaseAuthId,
            username: supabaseAuthId,
            displayName: `Queue Player ${idx + 1}`,
            doublesRating: 1400 + idx * 50,
          },
        }),
      ),
    );

    currentAuthId = authIds[0]!;
    const createRes = await app.inject({
      method: "POST",
      url: "/rooms",
      payload: { name: "Queue E2E Room", preferredType: MatchType.DOUBLES },
    });
    expect(createRes.statusCode).toBe(201);
    const room = createRes.json();

    for (let i = 1; i < authIds.length; i++) {
      currentAuthId = authIds[i]!;
      const joinRes = await app.inject({
        method: "POST",
        url: "/rooms/join",
        payload: { joinCode: room.code },
      });
      expect(joinRes.statusCode).toBe(201);
    }

    currentAuthId = authIds[0]!;
    const genRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/queue/generate`,
      payload: { matchType: MatchType.DOUBLES },
    });
    expect(genRes.statusCode).toBe(201);
    const match = genRes.json();
    expect(match.status).toBe(MatchStatus.UP_NEXT);
    expect(match.players).toHaveLength(4);

    const overrideRes = await app.inject({
      method: "PATCH",
      url: `/rooms/${room.id}/queue/up-next/${match.id}`,
      payload: {
        team1UserIds: [users[0]!.id, users[3]!.id],
        team2UserIds: [users[1]!.id, users[2]!.id],
      },
    });
    expect(overrideRes.statusCode).toBe(200);
    const overridden = overrideRes.json();
    expect(overridden.isQmOverridden).toBe(true);

    const cancelRes = await app.inject({
      method: "DELETE",
      url: `/rooms/${room.id}/queue/up-next/${match.id}`,
    });
    expect(cancelRes.statusCode).toBe(200);

    const participants = await prisma.roomParticipant.findMany({
      where: { roomId: room.id },
    });
    expect(participants.every((p) => p.queueStatus === ParticipantQueueStatus.WAITING)).toBe(true);

    await prisma.room.delete({ where: { id: room.id } });
  });

  it("blocks toggleBench while ON_DECK/PLAYING/LEFT and releases Walk-in Guests on cancel/override", async () => {
    const authIds = ["e2e-queue-qm2", "e2e-queue-p5", "e2e-queue-p6"];
    const users = await Promise.all(
      authIds.map((supabaseAuthId, idx) =>
        prisma.user.upsert({
          where: { supabaseAuthId },
          update: {},
          create: {
            supabaseAuthId,
            username: supabaseAuthId,
            displayName: `Queue Guard ${idx + 1}`,
          },
        }),
      ),
    );

    currentAuthId = authIds[0]!;
    const createRes = await app.inject({
      method: "POST",
      url: "/rooms",
      payload: { name: "Queue Guard Room", preferredType: MatchType.SINGLES },
    });
    expect(createRes.statusCode).toBe(201);
    const room = createRes.json();

    for (let i = 1; i < authIds.length; i++) {
      currentAuthId = authIds[i]!;
      await app.inject({
        method: "POST",
        url: "/rooms/join",
        payload: { joinCode: room.code },
      });
    }

    currentAuthId = authIds[0]!;
    const guestRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/guests`,
      payload: { guestName: "Guest Lee", skillTier: "INTERMEDIATE" },
    });
    expect(guestRes.statusCode).toBe(201);
    const guestParticipantId = guestRes.json().participant.id as string;
    const p1Participant = await prisma.roomParticipant.findUniqueOrThrow({
      where: { roomId_userId: { roomId: room.id, userId: users[0]!.id } },
    });

    // Manual UP_NEXT with a Walk-in Guest
    const manualRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/queue/manual`,
      payload: {
        matchType: MatchType.SINGLES,
        team1ParticipantIds: [p1Participant.id],
        team2ParticipantIds: [guestParticipantId],
      },
    });
    expect(manualRes.statusCode).toBe(201);
    const match = manualRes.json();

    // toggleBench while ON_DECK fails with 409
    const benchOnDeck = await app.inject({
      method: "PATCH",
      url: `/rooms/${room.id}/queue/bench/${users[0]!.id}`,
      payload: { status: "BENCHED" },
    });
    expect(benchOnDeck.statusCode).toBe(409);

    // Override out the Walk-in Guest -> guest is released to WAITING
    const overrideRes = await app.inject({
      method: "PATCH",
      url: `/rooms/${room.id}/queue/up-next/${match.id}`,
      payload: {
        team1UserIds: [users[0]!.id],
        team2UserIds: [users[1]!.id],
      },
    });
    expect(overrideRes.statusCode).toBe(200);
    const releasedGuest = await prisma.roomParticipant.findUniqueOrThrow({
      where: { id: guestParticipantId },
    });
    expect(releasedGuest.queueStatus).toBe(ParticipantQueueStatus.WAITING);

    // Attempting to override in a PLAYING player fails with 409
    await prisma.roomParticipant.update({
      where: { roomId_userId: { roomId: room.id, userId: users[2]!.id } },
      data: { queueStatus: ParticipantQueueStatus.PLAYING },
    });
    const overridePlaying = await app.inject({
      method: "PATCH",
      url: `/rooms/${room.id}/queue/up-next/${match.id}`,
      payload: {
        team1UserIds: [users[0]!.id],
        team2UserIds: [users[2]!.id],
      },
    });
    expect(overridePlaying.statusCode).toBe(409);

    // Cancel UP_NEXT with a Walk-in Guest releases guest back to WAITING
    await app.inject({
      method: "PATCH",
      url: `/rooms/${room.id}/queue/up-next/${match.id}`,
      payload: {
        team1ParticipantIds: [p1Participant.id],
        team2ParticipantIds: [guestParticipantId],
      },
    });
    const cancelRes = await app.inject({
      method: "DELETE",
      url: `/rooms/${room.id}/queue/up-next/${match.id}`,
    });
    expect(cancelRes.statusCode).toBe(200);
    const guestAfterCancel = await prisma.roomParticipant.findUniqueOrThrow({
      where: { id: guestParticipantId },
    });
    expect(guestAfterCancel.queueStatus).toBe(ParticipantQueueStatus.WAITING);

    await prisma.matchPlayer.deleteMany({ where: { match: { roomId: room.id } } });
    await prisma.match.deleteMany({ where: { roomId: room.id } });
    await prisma.room.delete({ where: { id: room.id } });
  });
});
