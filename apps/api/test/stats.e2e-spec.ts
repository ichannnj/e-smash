import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { MatchFormat } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { SupabaseJwtGuard } from "../src/auth/supabase-jwt.guard";
import { StatsService } from "../src/stats/stats.service";

describe("Stats, Leaderboards & HeadToHead (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let statsService: StatsService;
  let winnerSub: string;
  let loserSub: string;
  let activeSub: string;
  let winnerId: string;
  let loserId: string;
  let roomId: string;
  let matchId: string;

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
          req.authUser = { supabaseAuthId: activeSub };
          return true;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
    statsService = app.get(StatsService);

    const winner = await prisma.user.create({
      data: {
        supabaseAuthId: `sub-stats-win-${Date.now()}`,
        username: `statswin_${Date.now()}`,
        displayName: "Stats Winner",
        singlesRating: 1200,
      },
    });
    const loser = await prisma.user.create({
      data: {
        supabaseAuthId: `sub-stats-lose-${Date.now()}`,
        username: `statslose_${Date.now()}`,
        displayName: "Stats Loser",
        singlesRating: 1200,
      },
    });
    winnerId = winner.id;
    loserId = loser.id;
    winnerSub = winner.supabaseAuthId!;
    loserSub = loser.supabaseAuthId!;
    activeSub = winnerSub;

    const room = await prisma.room.create({
      data: {
        name: "Stats E2E Room",
        code: `S${Date.now().toString().slice(-5)}`,
        hostUserId: winnerId,
      },
    });
    roomId = room.id;

    const p1 = await prisma.roomParticipant.create({
      data: {
        roomId,
        userId: winnerId,
        role: "HOST_QM",
        queueStatus: "PLAYING",
      },
    });
    const p2 = await prisma.roomParticipant.create({
      data: {
        roomId,
        userId: loserId,
        role: "PLAYER",
        queueStatus: "PLAYING",
      },
    });

    const match = await prisma.match.create({
      data: {
        roomId,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "LIVE",
        players: {
          create: [
            { participantId: p1.id, userId: winnerId, team: 1, ratingBefore: 1200 },
            { participantId: p2.id, userId: loserId, team: 2, ratingBefore: 1200 },
          ],
        },
      },
    });
    matchId = match.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("updates ELO ratings, Redis ZSET leaderboards, and HeadToHead on match completion", async () => {
    for (let seq = 0; seq < 21; seq++) {
      const res = await app.inject({
        method: "POST",
        url: `/matches/${matchId}/score`,
        payload: { expectedSequence: seq, scoringTeam: 1 },
      });
      expect(res.statusCode).toBe(201);
    }

    activeSub = loserSub;
    const confirmRes = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/confirm`,
    });
    expect(confirmRes.statusCode).toBe(201);
    activeSub = winnerSub;

    const updatedWinner = await prisma.user.findUnique({ where: { id: winnerId } });
    const updatedLoser = await prisma.user.findUnique({ where: { id: loserId } });
    expect(updatedWinner?.singlesRating).toBe(1216);
    expect(updatedLoser?.singlesRating).toBe(1184);

    const sessionLb = await app.inject({
      method: "GET",
      url: `/stats/leaderboards/session/${roomId}`,
    });
    expect(sessionLb.statusCode).toBe(200);
    expect(sessionLb.json()[0]).toMatchObject({
      rank: 1,
      userId: winnerId,
      wins: 1,
    });

    const weeklyLb = await app.inject({
      method: "GET",
      url: "/stats/leaderboards/weekly",
    });
    expect(weeklyLb.statusCode).toBe(200);
    expect(weeklyLb.json().some((e: { userId: string }) => e.userId === winnerId)).toBe(true);

    const h2hRes = await app.inject({
      method: "GET",
      url: "/stats/head-to-head",
    });
    expect(h2hRes.statusCode).toBe(200);
    expect(h2hRes.json()).toEqual([
      expect.objectContaining({
        opponentId: loserId,
        matchType: "SINGLES",
        wins: 1,
        losses: 0,
      }),
    ]);
  });

  it("excludes Walk-in Guest matches in ranked rooms from Global Elo and Weekly Leaderboard", async () => {
    const guestUserAuth = `e2e-guest-iso-human-${Date.now()}`;
    const human = await prisma.user.create({
      data: {
        supabaseAuthId: guestUserAuth,
        username: guestUserAuth,
        displayName: "Beginner Human",
        skillTier: "BEGINNER",
        singlesRating: 1000,
        doublesRating: 1000,
      },
    });
    const room = await prisma.room.create({
      data: {
        code: `ISO${Date.now().toString().slice(-3)}`,
        name: "Ranked Guest Isolation Room",
        hostUserId: human.id,
        isRanked: true,
        preferredType: "SINGLES",
      },
    });
    const humanP = await prisma.roomParticipant.create({
      data: { roomId: room.id, userId: human.id, role: "HOST_QM", effectiveRating: 1000 },
    });
    const guestP = await prisma.roomParticipant.create({
      data: { roomId: room.id, guestName: "Fake Pro", effectiveRating: 1700 },
    });
    const match = await prisma.match.create({
      data: {
        roomId: room.id,
        matchType: "SINGLES",
        format: MatchFormat.BWF_BEST_OF_3,
        status: "LIVE",
        umpireUserId: human.id,
        players: {
          create: [
            { participantId: humanP.id, userId: human.id, team: 1, ratingBefore: 1000 },
            { participantId: guestP.id, userId: null, team: 2, ratingBefore: 1700 },
          ],
        },
      },
    });
    const matchPlayers = await prisma.matchPlayer.findMany({ where: { matchId: match.id } });

    await statsService.recordCompletedMatch(prisma, {
      id: match.id,
      roomId: room.id,
      clubId: null,
      isRanked: true,
      matchType: "SINGLES",
      winningTeam: 1,
      players: matchPlayers,
    });
    await statsService.updateLeaderboards({
      id: match.id,
      roomId: room.id,
      clubId: null,
      isRanked: true,
      matchType: "SINGLES",
      winningTeam: 1,
      players: matchPlayers,
    });

    const unchangedHuman = await prisma.user.findUniqueOrThrow({ where: { id: human.id } });
    expect(unchangedHuman.singlesRating).toBe(1000);

    const weeklyLb = await app.inject({
      method: "GET",
      url: "/stats/leaderboards/weekly",
    });
    expect(weeklyLb.statusCode).toBe(200);
    expect(weeklyLb.json().some((e: { userId: string }) => e.userId === human.id)).toBe(false);

    await prisma.matchPlayer.deleteMany({ where: { matchId: match.id } });
    await prisma.match.delete({ where: { id: match.id } });
    await prisma.room.delete({ where: { id: room.id } });
    await prisma.user.delete({ where: { id: human.id } });
  });
});
