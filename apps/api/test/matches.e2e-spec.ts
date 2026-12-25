import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { RedisService } from "../src/redis/redis.service";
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
        status: "LIVE",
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

    // Winning-team player cannot self-confirm in ranked match -> 403
    activeUserId = hostSub;
    const selfConfirmRes = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/confirm`,
    });
    expect(selfConfirmRes.statusCode).toBe(403);

    // Losing-team player can confirm
    activeUserId = otherSub;
    const confirmRes = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/confirm`,
    });
    expect(confirmRes.statusCode).toBe(201);
    expect(confirmRes.json().status).toBe("COMPLETED");
  });

  it("enforces active-participant auth, losing-team dispute undo, atomic finalization, and queuedSince reset", async () => {
    const redis = app.get(RedisService).getClient();
    const ts = Date.now();
    const [qm, p1, p2, outsider, leftUser] = await Promise.all([
      prisma.user.create({
        data: { supabaseAuthId: `sub-qm-${ts}`, username: `qm_${ts}`, displayName: "QM" },
      }),
      prisma.user.create({
        data: { supabaseAuthId: `sub-p1-${ts}`, username: `p1_${ts}`, displayName: "P1" },
      }),
      prisma.user.create({
        data: { supabaseAuthId: `sub-p2-${ts}`, username: `p2_${ts}`, displayName: "P2" },
      }),
      prisma.user.create({
        data: {
          supabaseAuthId: `sub-out-${ts}`,
          username: `out_${ts}`,
          displayName: "Outsider",
        },
      }),
      prisma.user.create({
        data: { supabaseAuthId: `sub-left-${ts}`, username: `left_${ts}`, displayName: "Left" },
      }),
    ]);

    const room = await prisma.room.create({
      data: {
        name: "Private Ranked Room",
        code: `P${ts.toString().slice(-5)}`,
        hostUserId: qm.id,
        visibility: "PRIVATE",
        isRanked: true,
      },
    });
    const earlyJoin = new Date(Date.now() - 600_000);
    const [qmPart, part1, part2] = await Promise.all([
      prisma.roomParticipant.create({
        data: { roomId: room.id, userId: qm.id, role: "HOST_QM", queueStatus: "WAITING" },
      }),
      prisma.roomParticipant.create({
        data: {
          roomId: room.id,
          userId: p1.id,
          role: "PLAYER",
          queueStatus: "PLAYING",
          queuedSince: earlyJoin,
        },
      }),
      prisma.roomParticipant.create({
        data: {
          roomId: room.id,
          userId: p2.id,
          role: "PLAYER",
          queueStatus: "PLAYING",
          queuedSince: earlyJoin,
        },
      }),
      prisma.roomParticipant.create({
        data: { roomId: room.id, userId: leftUser.id, role: "PLAYER", queueStatus: "LEFT" },
      }),
    ]);

    const m = await prisma.match.create({
      data: {
        roomId: room.id,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "LIVE",
        players: {
          create: [
            { participantId: part1.id, userId: p1.id, team: 1, ratingBefore: 1200 },
            { participantId: part2.id, userId: p2.id, team: 2, ratingBefore: 1200 },
          ],
        },
      },
    });

    // Outsider and LEFT participant get 403 on private getMatch & mutations
    for (const sub of [outsider.supabaseAuthId!, leftUser.supabaseAuthId!]) {
      activeUserId = sub;
      expect((await app.inject({ method: "GET", url: `/matches/${m.id}` })).statusCode).toBe(403);
      expect(
        (await app.inject({ method: "POST", url: `/matches/${m.id}/umpire/claim` })).statusCode,
      ).toBe(403);
      expect(
        (
          await app.inject({
            method: "POST",
            url: `/matches/${m.id}/score`,
            payload: { expectedSequence: 0, scoringTeam: 1 },
          })
        ).statusCode,
      ).toBe(403);
      expect(
        (await app.inject({ method: "POST", url: `/matches/${m.id}/confirm` })).statusCode,
      ).toBe(403);
    }

    // Playing non-QM cannot claim umpire in ranked room when bystander QM exists
    activeUserId = p1.supabaseAuthId!;
    expect(
      (await app.inject({ method: "POST", url: `/matches/${m.id}/umpire/claim` })).statusCode,
    ).toBe(403);

    // Non-playing QM claims umpire and scores 21-0 to PENDING_CONFIRM
    activeUserId = qm.supabaseAuthId!;
    expect(
      (await app.inject({ method: "POST", url: `/matches/${m.id}/umpire/claim` })).statusCode,
    ).toBe(201);

    // Non-umpire active player receives 403 on scorePoint
    activeUserId = p1.supabaseAuthId!;
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/matches/${m.id}/score`,
          payload: { expectedSequence: 0, scoringTeam: 1 },
        })
      ).statusCode,
    ).toBe(403);

    activeUserId = qm.supabaseAuthId!;
    let seq = 0;
    for (let i = 0; i < 21; i++) {
      const res = await app.inject({
        method: "POST",
        url: `/matches/${m.id}/score`,
        payload: { expectedSequence: seq, scoringTeam: 1 },
      });
      expect(res.statusCode).toBe(201);
      seq = res.json().sequence;
    }

    // Losing player disputes winning point during PENDING_CONFIRM -> reverts to LIVE
    activeUserId = p2.supabaseAuthId!;
    const disputeRes = await app.inject({
      method: "POST",
      url: `/matches/${m.id}/undo`,
      payload: { expectedSequence: seq },
    });
    expect(disputeRes.statusCode).toBe(201);
    expect(disputeRes.json().match.status).toBe("LIVE");
    seq = disputeRes.json().sequence;

    // QM scores winning point again
    activeUserId = qm.supabaseAuthId!;
    const winRes = await app.inject({
      method: "POST",
      url: `/matches/${m.id}/score`,
      payload: { expectedSequence: seq, scoringTeam: 1 },
    });
    expect(winRes.statusCode).toBe(201);
    expect(winRes.json().match.status).toBe("PENDING_CONFIRM");

    // Race confirmResult between losing player and non-playing QM -> atomic CAS finalizes once
    const [c1, c2] = await Promise.all([
      (() => {
        activeUserId = p2.supabaseAuthId!;
        return app.inject({ method: "POST", url: `/matches/${m.id}/confirm` });
      })(),
      (() => {
        activeUserId = qm.supabaseAuthId!;
        return app.inject({ method: "POST", url: `/matches/${m.id}/confirm` });
      })(),
    ]);
    expect(c1.statusCode).toBe(201);
    expect(c2.statusCode).toBe(201);

    const updatedP1 = await prisma.user.findUnique({ where: { id: p1.id } });
    const updatedP2 = await prisma.user.findUnique({ where: { id: p2.id } });
    expect(updatedP1?.singlesRating).toBe(1216);
    expect(updatedP2?.singlesRating).toBe(1184);

    // Redis umpire lock is cleared
    expect(await redis.get(`lock:umpire:${m.id}`)).toBeNull();

    // queuedSince was reset on completion (#117)
    const finishedP1 = await prisma.roomParticipant.findUnique({ where: { id: part1.id } });
    expect(finishedP1!.queuedSince.getTime()).toBeGreaterThan(earlyJoin.getTime() + 60_000);
    expect(qmPart.id).toBeTruthy();
  });
});
