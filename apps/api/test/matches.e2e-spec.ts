import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { SupabaseJwtGuard } from "../src/auth/supabase-jwt.guard";

describe("Matches & Scoring (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let hostUserId: string;
  let otherUserId: string;
  let hostSub: string;
  let otherSub: string;
  let activeUserId: string;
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
          req.authUser = {
            supabaseAuthId: activeUserId,
          };
          return true;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);

    const host = await prisma.user.create({
      data: {
        supabaseAuthId: `sub-match-host-${Date.now()}`,
        username: `matchhost_${Date.now()}`,
        displayName: "Match Host",
      },
    });
    const other = await prisma.user.create({
      data: {
        supabaseAuthId: `sub-match-other-${Date.now()}`,
        username: `matchother_${Date.now()}`,
        displayName: "Match Other",
      },
    });
    hostUserId = host.id;
    otherUserId = other.id;
    hostSub = host.supabaseAuthId!;
    otherSub = other.supabaseAuthId!;
    activeUserId = hostSub;

    const room = await prisma.room.create({
      data: {
        name: "Match E2E Room",
        code: `M${Date.now().toString().slice(-5)}`,
        hostUserId,
      },
    });

    const p1 = await prisma.roomParticipant.create({
      data: {
        roomId: room.id,
        userId: hostUserId,
        role: "HOST_QM",
        queueStatus: "PLAYING",
      },
    });
    const p2 = await prisma.roomParticipant.create({
      data: {
        roomId: room.id,
        userId: otherUserId,
        role: "PLAYER",
        queueStatus: "PLAYING",
      },
    });

    const match = await prisma.match.create({
      data: {
        roomId: room.id,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "UP_NEXT",
        players: {
          create: [
            { participantId: p1.id, userId: hostUserId, team: 1, ratingBefore: 1200 },
            { participantId: p2.id, userId: otherUserId, team: 2, ratingBefore: 1200 },
          ],
        },
      },
    });
    matchId = match.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("claims umpire lock with fencing token, rejects concurrent claim, and releases", async () => {
    activeUserId = hostSub;
    const claimRes = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/umpire/claim`,
    });
    expect(claimRes.statusCode).toBe(201);
    const { lockToken, match } = claimRes.json();
    expect(lockToken).toBeTruthy();
    expect(match.status).toBe("LIVE");

    activeUserId = otherSub;
    const conflictRes = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/umpire/claim`,
    });
    expect(conflictRes.statusCode).toBe(409);

    activeUserId = hostSub;
    const releaseRes = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/umpire/release`,
      payload: { lockToken },
    });
    expect(releaseRes.statusCode).toBe(201);
  });

  it("scores points with expectedSequence, rejects stale sequence, undoes, and confirms", async () => {
    activeUserId = hostSub;

    // Score 1st point (expectedSequence: 0 -> 1)
    const s1 = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/score`,
      payload: { expectedSequence: 0, scoringTeam: 1 },
    });
    expect(s1.statusCode).toBe(201);
    expect(s1.json().sequence).toBe(1);

    // Stale sequence (expectedSequence: 0) -> 409
    const stale = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/score`,
      payload: { expectedSequence: 0, scoringTeam: 1 },
    });
    expect(stale.statusCode).toBe(409);

    // Undo (expectedSequence: 1 -> 2)
    const undo = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/undo`,
      payload: { expectedSequence: 1 },
    });
    expect(undo.statusCode).toBe(201);
    expect(undo.json().sequence).toBe(2);

    // Score 21 points for team 1 to reach PENDING_CONFIRM
    let seq = 2;
    for (let i = 0; i < 21; i++) {
      const res = await app.inject({
        method: "POST",
        url: `/matches/${matchId}/score`,
        payload: { expectedSequence: seq, scoringTeam: 1 },
      });
      expect(res.statusCode).toBe(201);
      seq = res.json().sequence;
    }

    const confirmRes = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/confirm`,
    });
    expect(confirmRes.statusCode).toBe(201);
    expect(confirmRes.json().status).toBe("COMPLETED");
  });
});
