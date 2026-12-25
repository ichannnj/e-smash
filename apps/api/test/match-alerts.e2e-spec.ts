import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { WS_EVENTS } from "@esmash/shared";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { SupabaseJwtGuard } from "../src/auth/supabase-jwt.guard";
import { RedisService } from "../src/redis/redis.service";
import { RoomsGateway } from "../src/rooms/rooms.gateway";
import { StatsService } from "../src/stats/stats.service";

describe("Match alerts (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let gateway: RoomsGateway;
  let activeUserId: string;
  let host: { id: string; supabaseAuthId: string | null; displayName: string };
  let playerA: { id: string; supabaseAuthId: string | null; displayName: string };
  let playerB: { id: string; supabaseAuthId: string | null; displayName: string };
  let nextPlayer: { id: string; supabaseAuthId: string | null; displayName: string };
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

    host = await prisma.user.create({
      data: {
        supabaseAuthId: `ma-host-${stamp}`,
        username: `ma_host_${stamp}`,
        displayName: "Alert Host",
      },
    });
    playerA = await prisma.user.create({
      data: {
        supabaseAuthId: `ma-a-${stamp}`,
        username: `ma_a_${stamp}`,
        displayName: "Alert Player A",
      },
    });
    playerB = await prisma.user.create({
      data: {
        supabaseAuthId: `ma-b-${stamp}`,
        username: `ma_b_${stamp}`,
        displayName: "Alert Player B",
      },
    });
    nextPlayer = await prisma.user.create({
      data: {
        supabaseAuthId: `ma-next-${stamp}`,
        username: `ma_next_${stamp}`,
        displayName: "Alert Next Player",
      },
    });
  });

  beforeEach(() => {
    jest.spyOn(gateway, "emitToUser").mockImplementation(() => undefined);
    jest.spyOn(gateway, "emitToRoom").mockImplementation(() => undefined);
    jest.spyOn(gateway, "emitToMatch").mockImplementation(() => undefined);
    jest.spyOn(gateway, "emitRoomSnapshot").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    try {
      const userIds = [host.id, playerA.id, playerB.id, nextPlayer.id];
      const redis = app.get(RedisService).getClient();
      const stats = app.get(StatsService);
      await redis.zrem(stats.weeklyLeaderboardKey(), ...userIds);
      await prisma.headToHead.deleteMany({
        where: {
          OR: [{ playerAId: { in: userIds } }, { playerBId: { in: userIds } }],
        },
      });
      await prisma.court.updateMany({
        where: { roomId: { in: roomIds } },
        data: { currentMatchId: null },
      });
      await prisma.match.deleteMany({ where: { roomId: { in: roomIds } } });
      await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await app.close();
    }
  });

  async function createFixture() {
    roomCounter += 1;
    const room = await prisma.room.create({
      data: {
        code: `MA${stamp.toString(36).slice(-4).toUpperCase()}${roomCounter}`,
        name: "Match Alerts E2E Room",
        hostUserId: host.id,
        courts: { create: { label: "Court 3", sortOrder: 1 } },
        participants: {
          create: [
            { userId: host.id, role: "HOST_QM", queueStatus: "PLAYING" },
            { userId: playerA.id, role: "PLAYER" },
            { userId: playerB.id, role: "PLAYER" },
            { userId: nextPlayer.id, role: "PLAYER", queueStatus: "ON_DECK" },
            { guestName: "Guest Opponent", role: "PLAYER" },
          ],
        },
      },
      include: { courts: true, participants: true },
    });
    roomIds.push(room.id);
    const court = room.courts[0]!;
    const participantId = (userId: string) =>
      room.participants.find((participant) => participant.userId === userId)!.id;
    const guestParticipant = room.participants.find((participant) => participant.guestName)!;

    const match = await prisma.match.create({
      data: {
        roomId: room.id,
        courtId: court.id,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "LIVE",
        startedAt: new Date(),
        players: {
          create: [
            {
              participantId: participantId(playerA.id),
              userId: playerA.id,
              team: 1,
              ratingBefore: 1200,
            },
            {
              participantId: participantId(playerB.id),
              userId: playerB.id,
              team: 2,
              ratingBefore: 1200,
            },
          ],
        },
      },
    });
    await prisma.court.update({
      where: { id: court.id },
      data: { currentMatchId: match.id },
    });
    await prisma.match.create({
      data: {
        roomId: room.id,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "UP_NEXT",
        players: {
          create: [
            {
              participantId: participantId(nextPlayer.id),
              userId: nextPlayer.id,
              team: 1,
              ratingBefore: 1200,
            },
            {
              participantId: guestParticipant.id,
              userId: null,
              team: 2,
              ratingBefore: 1200,
            },
          ],
        },
      },
    });
    return { room, court, match, guestParticipant };
  }

  async function scorePoints(matchId: string, scoringTeam: 1 | 2, count: number, from = 0) {
    let sequence = from;
    let lastStatus = "";
    for (let index = 0; index < count; index += 1) {
      const res = await app.inject({
        method: "POST",
        url: `/matches/${matchId}/score`,
        payload: { expectedSequence: sequence, scoringTeam },
      });
      expect(res.statusCode).toBe(201);
      sequence = res.json().sequence;
      lastStatus = res.json().match.status;
    }
    return { sequence, nextStatus: lastStatus };
  }

  it("latches near-end reminders once per set and never resets the latch on undo", async () => {
    const { room, match } = await createFixture();
    activeUserId = host.supabaseAuthId!;

    const beforeThreshold = await scorePoints(match.id, 1, 17);
    const earlyNearEnd = (gateway.emitToUser as jest.Mock).mock.calls.filter(
      (call) => call[1] === WS_EVENTS.SERVER.MATCH_NEAR_END,
    );
    expect(earlyNearEnd).toHaveLength(0);
    expect(beforeThreshold.nextStatus).toBe("LIVE");

    const threshold = await scorePoints(match.id, 1, 1, beforeThreshold.sequence);
    expect(threshold.nextStatus).toBe("LIVE");
    const nearEndCalls = (gateway.emitToUser as jest.Mock).mock.calls.filter(
      (call) => call[1] === WS_EVENTS.SERVER.MATCH_NEAR_END,
    );
    expect(nearEndCalls.map((call) => call[0]).sort()).toEqual([host.id, nextPlayer.id].sort());
    expect(nearEndCalls[0][2]).toMatchObject({
      matchId: match.id,
      roomId: room.id,
      courtId: match.courtId,
      courtLabel: "Court 3",
      setNumber: 1,
      team1Score: 18,
      team2Score: 0,
    });

    const latched = await prisma.match.findUniqueOrThrow({ where: { id: match.id } });
    expect(latched.nearEndAlertedSet).toBe(1);
    expect(latched.nearEndAlertSentAt).toBeTruthy();

    const undoRes = await app.inject({
      method: "POST",
      url: `/matches/${match.id}/undo`,
      payload: { expectedSequence: threshold.sequence },
    });
    expect(undoRes.statusCode).toBe(201);
    const afterUndo = await prisma.match.findUniqueOrThrow({ where: { id: match.id } });
    expect(afterUndo.nearEndAlertedSet).toBe(1);
    expect(afterUndo.nearEndAlertSentAt?.getTime()).toBe(latched.nearEndAlertSentAt!.getTime());

    (gateway.emitToUser as jest.Mock).mockClear();
    await scorePoints(match.id, 1, 1, undoRes.json().sequence);
    const replayCalls = (gateway.emitToUser as jest.Mock).mock.calls.filter(
      (call) => call[1] === WS_EVENTS.SERVER.MATCH_NEAR_END,
    );
    expect(replayCalls).toHaveLength(0);
  });

  it("emits match:finished for PENDING_CONFIRM and COMPLETED with personal ratings", async () => {
    const { match } = await createFixture();
    activeUserId = host.supabaseAuthId!;

    const { nextStatus } = await scorePoints(match.id, 1, 21);
    expect(nextStatus).toBe("PENDING_CONFIRM");

    const pendingUserCalls = (gateway.emitToUser as jest.Mock).mock.calls.filter(
      (call) => call[1] === WS_EVENTS.SERVER.MATCH_FINISHED && call[2].status === "PENDING_CONFIRM",
    );
    expect(pendingUserCalls.map((call) => call[0]).sort()).toEqual([playerA.id, playerB.id].sort());
    expect(gateway.emitToMatch).toHaveBeenCalledWith(
      match.id,
      WS_EVENTS.SERVER.MATCH_FINISHED,
      expect.objectContaining({ matchId: match.id, status: "PENDING_CONFIRM" }),
    );
    expect(gateway.emitToRoom).toHaveBeenCalledWith(
      match.roomId,
      WS_EVENTS.SERVER.MATCH_FINISHED,
      expect.objectContaining({ matchId: match.id, status: "PENDING_CONFIRM" }),
    );

    activeUserId = playerB.supabaseAuthId!;
    (gateway.emitToUser as jest.Mock).mockClear();
    const confirmRes = await app.inject({
      method: "POST",
      url: `/matches/${match.id}/confirm`,
    });
    expect(confirmRes.statusCode).toBe(201);
    expect(confirmRes.json().status).toBe("COMPLETED");

    const completedCalls = (gateway.emitToUser as jest.Mock).mock.calls.filter(
      (call) => call[1] === WS_EVENTS.SERVER.MATCH_FINISHED && call[2].status === "COMPLETED",
    );
    expect(completedCalls.map((call) => call[0]).sort()).toEqual([playerA.id, playerB.id].sort());
    expect(completedCalls[0][2]).toMatchObject({
      matchId: match.id,
      status: "COMPLETED",
      winningTeam: 1,
    });
    expect(typeof completedCalls[0][2].ratingBefore).toBe("number");
    expect(typeof completedCalls[0][2].ratingAfter).toBe("number");
    expect(typeof completedCalls[0][2].ratingDelta).toBe("number");
    expect(gateway.emitToMatch).toHaveBeenCalledWith(
      match.id,
      WS_EVENTS.SERVER.MATCH_FINISHED,
      expect.objectContaining({ matchId: match.id, status: "COMPLETED" }),
    );
  });
});
