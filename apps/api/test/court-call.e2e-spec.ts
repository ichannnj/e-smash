import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { WS_EVENTS } from "@esmash/shared";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { SupabaseJwtGuard } from "../src/auth/supabase-jwt.guard";
import { CourtCallService } from "../src/rooms/court-call.service";
import { RoomsGateway } from "../src/rooms/rooms.gateway";

describe("Court Call lifecycle (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let gateway: RoomsGateway;
  let courtCallService: CourtCallService;
  let activeUserId: string;
  let host: { id: string; supabaseAuthId: string | null; displayName: string };
  let playerA: { id: string; supabaseAuthId: string | null; displayName: string };
  let playerB: { id: string; supabaseAuthId: string | null; displayName: string };
  const roomIds: string[] = [];
  const stamp = Date.now();
  let roomCounter = 0;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(SupabaseJwtGuard)
      .useValue({
        canActivate: (ctx: {
          switchToHttp: () => { getRequest: () => Record<string, unknown> };
        }) => {
          const req = ctx.switchToHttp().getRequest();
          req.authUser = { supabaseAuthId: activeUserId };
          return true;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
    gateway = app.get(RoomsGateway);
    courtCallService = app.get(CourtCallService);

    host = await prisma.user.create({
      data: {
        supabaseAuthId: `cc-host-${stamp}`,
        username: `cc_host_${stamp}`,
        displayName: "Host QM",
      },
    });
    playerA = await prisma.user.create({
      data: {
        supabaseAuthId: `cc-a-${stamp}`,
        username: `cc_a_${stamp}`,
        displayName: "Ayu Player",
      },
    });
    playerB = await prisma.user.create({
      data: {
        supabaseAuthId: `cc-b-${stamp}`,
        username: `cc_b_${stamp}`,
        displayName: "Budi Player",
      },
    });
  });

  beforeEach(() => {
    jest.spyOn(gateway, "emitToUser").mockImplementation(() => undefined);
    jest.spyOn(gateway, "emitToRoom").mockImplementation(() => undefined);
    jest.spyOn(gateway, "emitRoomSnapshot").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    try {
      await prisma.court.updateMany({
        where: { roomId: { in: roomIds } },
        data: { currentMatchId: null },
      });
      await prisma.match.deleteMany({ where: { roomId: { in: roomIds } } });
      await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
      await prisma.user.deleteMany({
        where: { id: { in: [host.id, playerA.id, playerB.id] } },
      });
    } finally {
      await app.close();
    }
  });

  async function createFixture(
    options: { requireCourtCheckIn?: boolean; withGuest?: boolean } = {},
  ) {
    roomCounter += 1;
    const room = await prisma.room.create({
      data: {
        code: `CC${stamp.toString(36).slice(-4).toUpperCase()}${roomCounter}`,
        name: "Court Call E2E Room",
        requireCourtCheckIn: options.requireCourtCheckIn ?? true,
        hostUserId: host.id,
        courts: { create: { label: "Court 7", sortOrder: 1 } },
        participants: {
          create: [
            { userId: host.id, role: "HOST_QM", queueStatus: "PLAYING" },
            { userId: playerA.id, role: "PLAYER" },
            { userId: playerB.id, role: "PLAYER" },
            ...(options.withGuest ? [{ guestName: "Walk-in Guest", role: "PLAYER" as const }] : []),
          ],
        },
      },
      include: { courts: true, participants: true },
    });
    roomIds.push(room.id);

    const participantByUserId = (userId: string) =>
      room.participants.find((participant) => participant.userId === userId)!;
    const guestParticipant = room.participants.find((participant) => participant.guestName);
    const players: Array<{
      participantId: string;
      userId: string | null;
      team: number;
      ratingBefore: number;
    }> = [
      {
        participantId: participantByUserId(playerA.id).id,
        userId: playerA.id,
        team: 1,
        ratingBefore: 1200,
      },
      {
        participantId: participantByUserId(playerB.id).id,
        userId: playerB.id,
        team: 2,
        ratingBefore: 1200,
      },
    ];
    if (guestParticipant) {
      players.push({
        participantId: guestParticipant.id,
        userId: null,
        team: 1,
        ratingBefore: 1200,
      });
    }

    const match = await prisma.match.create({
      data: {
        roomId: room.id,
        matchType: guestParticipant ? "DOUBLES" : "SINGLES",
        format: "SINGLE_SET_21",
        status: "UP_NEXT",
        players: { create: players },
      },
    });
    return { room, court: room.courts[0]!, match, guestParticipant };
  }

  it("instant-launches a match when requireCourtCheckIn is disabled", async () => {
    const { room, court, match } = await createFixture({ requireCourtCheckIn: false });
    activeUserId = host.supabaseAuthId!;

    const res = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/courts/${court.id}/call`,
      payload: { matchId: match.id },
    });
    expect(res.statusCode).toBe(201);
    const snapshot = res.json();
    const updatedCourt = snapshot.courts.find((entry: { id: string }) => entry.id === court.id);
    const updatedMatch = snapshot.matches.find((entry: { id: string }) => entry.id === match.id);
    expect(updatedMatch.status).toBe("LIVE");
    expect(updatedMatch.courtId).toBe(court.id);
    expect(updatedMatch.startedAt).toBeTruthy();
    expect(updatedCourt.currentMatchId).toBe(match.id);
    expect(
      snapshot.participants.find((entry: { userId: string | null }) => entry.userId === playerA.id)
        .queueStatus,
    ).toBe("PLAYING");

    expect(gateway.emitToRoom).toHaveBeenCalledWith(
      room.id,
      WS_EVENTS.SERVER.COURT_MATCH_STARTED,
      expect.objectContaining({ matchId: match.id, courtId: court.id, courtLabel: "Court 7" }),
    );
    expect(gateway.emitToUser).not.toHaveBeenCalledWith(
      expect.any(String),
      WS_EVENTS.SERVER.COURT_CALL,
      expect.anything(),
    );
  });

  it("runs a Court Call through lock-in, guest toggles, extend, cancel, and force launch", async () => {
    const { room, court, match, guestParticipant } = await createFixture({ withGuest: true });
    activeUserId = host.supabaseAuthId!;

    const callRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/courts/${court.id}/call`,
      payload: { matchId: match.id },
    });
    expect(callRes.statusCode).toBe(201);
    const called = callRes.json();
    const calledMatch = called.matches.find((entry: { id: string }) => entry.id === match.id);
    expect(calledMatch.status).toBe("COURT_CALL");
    expect(calledMatch.callAttempt).toBe(1);
    expect(calledMatch.callDeadline).toBeTruthy();
    expect(
      calledMatch.players.find((p: { userId: string | null }) => p.userId === null).lockedInAt,
    ).toBeTruthy();
    expect(
      called.courts.find((entry: { id: string }) => entry.id === court.id).currentMatchId,
    ).toBe(match.id);

    const courtCallCalls = (gateway.emitToUser as jest.Mock).mock.calls.filter(
      (call) => call[1] === WS_EVENTS.SERVER.COURT_CALL,
    );
    expect(courtCallCalls.map((call) => call[0]).sort()).toEqual([playerA.id, playerB.id].sort());
    expect(courtCallCalls[0][2]).toMatchObject({
      matchId: match.id,
      courtId: court.id,
      courtLabel: "Court 7",
      callAttempt: 1,
    });
    expect(courtCallCalls[0][2].players).toHaveLength(3);

    activeUserId = playerA.supabaseAuthId!;
    const lockARes = await app.inject({
      method: "POST",
      url: `/matches/${match.id}/lock-in`,
    });
    expect(lockARes.statusCode).toBe(201);
    const afterA = lockARes.json().matches.find((entry: { id: string }) => entry.id === match.id);
    expect(afterA.status).toBe("COURT_CALL");
    expect(
      afterA.players.find((p: { userId: string }) => p.userId === playerA.id).lockedInAt,
    ).toBeTruthy();

    activeUserId = host.supabaseAuthId!;
    const guest = guestParticipant!;
    const unlockGuest = await app.inject({
      method: "POST",
      url: `/matches/${match.id}/guest-lock-in`,
      payload: { participantId: guest.id, lockedIn: false },
    });
    expect(unlockGuest.statusCode).toBe(201);
    expect(
      unlockGuest
        .json()
        .matches.find((entry: { id: string }) => entry.id === match.id)
        .players.find((p: { userId: string | null }) => p.userId === null).lockedInAt,
    ).toBeNull();

    activeUserId = playerB.supabaseAuthId!;
    const lockBRes = await app.inject({
      method: "POST",
      url: `/matches/${match.id}/lock-in`,
    });
    expect(lockBRes.statusCode).toBe(201);
    expect(
      lockBRes.json().matches.find((entry: { id: string }) => entry.id === match.id).status,
    ).toBe("COURT_CALL");

    activeUserId = host.supabaseAuthId!;
    const relockGuest = await app.inject({
      method: "POST",
      url: `/matches/${match.id}/guest-lock-in`,
      payload: { participantId: guest.id, lockedIn: true },
    });
    expect(relockGuest.statusCode).toBe(201);
    expect(
      relockGuest.json().matches.find((entry: { id: string }) => entry.id === match.id).status,
    ).toBe("LIVE");

    const newMatch = await prisma.match.create({
      data: {
        roomId: room.id,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "UP_NEXT",
        players: {
          create: [
            {
              participantId: room.participants.find((p) => p.userId === playerA.id)!.id,
              userId: playerA.id,
              team: 1,
              ratingBefore: 1200,
            },
            {
              participantId: room.participants.find((p) => p.userId === playerB.id)!.id,
              userId: playerB.id,
              team: 2,
              ratingBefore: 1200,
            },
          ],
        },
      },
    });
    await prisma.court.update({ where: { id: court.id }, data: { currentMatchId: null } });

    const secondCall = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/courts/${court.id}/call`,
      payload: { matchId: newMatch.id },
    });
    expect(secondCall.statusCode).toBe(201);

    const extendRes = await app.inject({
      method: "POST",
      url: `/matches/${newMatch.id}/court-call/extend`,
    });
    expect(extendRes.statusCode).toBe(201);
    const extended = extendRes
      .json()
      .matches.find((entry: { id: string }) => entry.id === newMatch.id);
    expect(extended.status).toBe("COURT_CALL");
    expect(extended.callAttempt).toBe(2);
    expect(new Date(extended.callDeadline).getTime()).toBeGreaterThan(
      new Date(calledMatch.callDeadline).getTime(),
    );

    activeUserId = playerA.supabaseAuthId!;
    const forbiddenCancel = await app.inject({
      method: "POST",
      url: `/matches/${newMatch.id}/court-call/cancel`,
    });
    expect(forbiddenCancel.statusCode).toBe(403);

    activeUserId = host.supabaseAuthId!;
    const cancelRes = await app.inject({
      method: "POST",
      url: `/matches/${newMatch.id}/court-call/cancel`,
    });
    expect(cancelRes.statusCode).toBe(201);
    const cancelled = cancelRes
      .json()
      .matches.find((entry: { id: string }) => entry.id === newMatch.id);
    expect(cancelled.status).toBe("UP_NEXT");
    expect(cancelled.courtId).toBeNull();
    expect(cancelled.callDeadline).toBeNull();
    expect(
      cancelRes.json().courts.find((entry: { id: string }) => entry.id === court.id).currentMatchId,
    ).toBeNull();

    const recalcCall = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/courts/${court.id}/call`,
      payload: { matchId: newMatch.id },
    });
    expect(recalcCall.statusCode).toBe(201);
    const recalcMatch = recalcCall
      .json()
      .matches.find((entry: { id: string }) => entry.id === newMatch.id);
    expect(recalcMatch.status).toBe("COURT_CALL");
    expect(recalcMatch.callAttempt).toBe(3);

    const forceRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/courts/${court.id}/launch`,
      payload: { matchId: newMatch.id },
    });
    expect(forceRes.statusCode).toBe(201);
    expect(
      forceRes.json().matches.find((entry: { id: string }) => entry.id === newMatch.id).status,
    ).toBe("LIVE");
  });

  it("notifies QMs when a court call times out without mutating match state", async () => {
    const { room, court, match } = await createFixture();
    activeUserId = host.supabaseAuthId!;

    const callRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/courts/${court.id}/call`,
      payload: { matchId: match.id },
    });
    expect(callRes.statusCode).toBe(201);
    (gateway.emitToUser as jest.Mock).mockClear();

    await courtCallService.handleCourtCallTimeout(match.id, 999);
    expect(gateway.emitToUser).not.toHaveBeenCalled();

    const refreshBefore = await prisma.match.findUniqueOrThrow({ where: { id: match.id } });
    await courtCallService.handleCourtCallTimeout(match.id, refreshBefore.callAttempt);

    expect(gateway.emitToUser).toHaveBeenCalledWith(
      host.id,
      WS_EVENTS.SERVER.COURT_CALL_UPDATED,
      expect.objectContaining({
        matchId: match.id,
        roomId: room.id,
        courtId: court.id,
        expired: true,
        status: "COURT_CALL",
        callAttempt: 1,
        missingPlayerNames: expect.arrayContaining([playerA.displayName, playerB.displayName]),
      }),
    );
    expect(gateway.emitToUser).not.toHaveBeenCalledWith(
      playerA.id,
      WS_EVENTS.SERVER.COURT_CALL_UPDATED,
      expect.anything(),
    );

    const refreshAfter = await prisma.match.findUniqueOrThrow({ where: { id: match.id } });
    expect(refreshAfter.status).toBe("COURT_CALL");
    expect(refreshAfter.courtId).toBe(court.id);
    expect(refreshAfter.callAttempt).toBe(refreshBefore.callAttempt);
  });
});
