import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { createHmac } from "crypto";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";

function signTestJwt(sub: string, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

describe("Club stats, ratings & scoped HeadToHead (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  const jwtSecret = "test-e2e-club-stats-secret";
  const ts = Date.now();
  const ownerAuthId = `e2e-clubstats-owner-${ts}`;
  const memberAuthId = `e2e-clubstats-member-${ts}`;
  const outsiderAuthId = `e2e-clubstats-outsider-${ts}`;

  let ownerToken: string;
  let memberToken: string;
  let outsiderToken: string;
  let ownerId: string;
  let memberId: string;
  let clubId: string;
  let inviteCode: string;
  let casualRoomId: string;

  async function createLiveMatch(roomId: string): Promise<string> {
    const participants = await prisma.roomParticipant.findMany({ where: { roomId } });
    const ownerP = participants.find((p) => p.userId === ownerId)!;
    const memberP = participants.find((p) => p.userId === memberId)!;
    const match = await prisma.match.create({
      data: {
        roomId,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "LIVE",
        players: {
          create: [
            {
              participantId: ownerP.id,
              userId: ownerId,
              team: 1,
              ratingBefore: ownerP.effectiveRating,
            },
            {
              participantId: memberP.id,
              userId: memberId,
              team: 2,
              ratingBefore: memberP.effectiveRating,
            },
          ],
        },
      },
    });
    return match.id;
  }

  async function completeMatch(matchId: string) {
    for (let seq = 0; seq < 21; seq++) {
      const res = await app.inject({
        method: "POST",
        url: `/matches/${matchId}/score`,
        headers: { authorization: `Bearer ${ownerToken}` },
        payload: { expectedSequence: seq, scoringTeam: 1 },
      });
      expect(res.statusCode).toBe(201);
    }
    const confirmRes = await app.inject({
      method: "POST",
      url: `/matches/${matchId}/confirm`,
      headers: { authorization: `Bearer ${memberToken}` },
    });
    expect(confirmRes.statusCode).toBe(201);
  }

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = jwtSecret;
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    prisma = app.get(PrismaService);

    const owner = await prisma.user.create({
      data: {
        supabaseAuthId: ownerAuthId,
        username: `cs_owner_${ts}`,
        displayName: "Club Stats Owner",
        singlesRating: 1300,
        doublesRating: 1450,
      },
    });
    const member = await prisma.user.create({
      data: {
        supabaseAuthId: memberAuthId,
        username: `cs_member_${ts}`,
        displayName: "Club Stats Member",
        singlesRating: 1400,
        doublesRating: 1600,
      },
    });
    await prisma.user.create({
      data: {
        supabaseAuthId: outsiderAuthId,
        username: `cs_outsider_${ts}`,
        displayName: "Club Stats Outsider",
      },
    });
    ownerId = owner.id;
    memberId = member.id;
    ownerToken = signTestJwt(ownerAuthId, jwtSecret);
    memberToken = signTestJwt(memberAuthId, jwtSecret);
    outsiderToken = signTestJwt(outsiderAuthId, jwtSecret);
  });

  afterAll(async () => {
    if (clubId) {
      const rooms = await prisma.room.findMany({ where: { clubId }, select: { id: true } });
      const roomIds = rooms.map((r) => r.id);
      if (roomIds.length > 0) {
        await prisma.matchPlayer.deleteMany({ where: { match: { roomId: { in: roomIds } } } });
        await prisma.match.deleteMany({ where: { roomId: { in: roomIds } } });
        await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
      }
      await prisma.club.deleteMany({ where: { id: clubId } });
    }
    await prisma.user.deleteMany({
      where: { supabaseAuthId: { in: [ownerAuthId, memberAuthId, outsiderAuthId] } },
    });
    await app.close();
  });

  it("seeds Club ratings on create/join and matchmakes using Club ratings", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/clubs",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Club Stats League", visibility: "PUBLIC" },
    });
    expect(createRes.statusCode).toBe(201);
    const club = createRes.json();
    clubId = club.id;
    inviteCode = club.inviteCode;

    const ownerMember = await prisma.clubMember.findUniqueOrThrow({
      where: { clubId_userId: { clubId, userId: ownerId } },
    });
    expect(ownerMember.clubSinglesRating).toBe(1300);
    expect(ownerMember.clubDoublesRating).toBe(1450);

    const joinRes = await app.inject({
      method: "POST",
      url: "/clubs/join",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { inviteCode },
    });
    expect(joinRes.statusCode).toBe(201);
    expect(joinRes.json().myMembership.clubSinglesRating).toBe(1400);
    expect(joinRes.json().myMembership.clubDoublesRating).toBe(1600);

    const createRoomRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {
        name: "Casual Club Night",
        clubId,
        preferredType: "SINGLES",
        isRanked: false,
      },
    });
    expect(createRoomRes.statusCode).toBe(201);
    const room = createRoomRes.json();
    casualRoomId = room.id;
    expect(room.participants[0].effectiveRating).toBe(1300);

    const joinRoomRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { joinCode: room.code },
    });
    expect(joinRoomRes.statusCode).toBe(201);
    const memberParticipant = joinRoomRes
      .json()
      .participants.find((p: { userId: string }) => p.userId === memberId);
    expect(memberParticipant.effectiveRating).toBe(1400);

    // Make global ratings distinct so queue ratings prove they come from ClubMember.
    await prisma.user.updateMany({
      where: { id: { in: [ownerId, memberId] } },
      data: { singlesRating: 1100, doublesRating: 1100 },
    });

    const genRes = await app.inject({
      method: "POST",
      url: `/rooms/${casualRoomId}/queue/generate`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { matchType: "SINGLES" },
    });
    expect(genRes.statusCode).toBe(201);
    const generated = genRes.json();
    const byUser = new Map(
      generated.players.map((p: { userId: string; ratingBefore: number }) => [
        p.userId,
        p.ratingBefore,
      ]),
    );
    expect(byUser.get(ownerId)).toBe(1300);
    expect(byUser.get(memberId)).toBe(1400);

    await app.inject({
      method: "DELETE",
      url: `/rooms/${casualRoomId}/queue/up-next/${generated.id}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
  });

  it("updates ClubMember stats, Club ratings and Club H2H while gating global updates on isRanked", async () => {
    const matchId = await createLiveMatch(casualRoomId);
    await completeMatch(matchId);

    const ownerMember = await prisma.clubMember.findUniqueOrThrow({
      where: { clubId_userId: { clubId, userId: ownerId } },
    });
    const memberMember = await prisma.clubMember.findUniqueOrThrow({
      where: { clubId_userId: { clubId, userId: memberId } },
    });
    expect(ownerMember.gamesPlayed).toBe(1);
    expect(ownerMember.wins).toBe(1);
    expect(ownerMember.losses).toBe(0);
    expect(ownerMember.clubSinglesRating).toBeGreaterThan(1300);
    expect(ownerMember.clubDoublesRating).toBe(1450);
    expect(memberMember.gamesPlayed).toBe(1);
    expect(memberMember.wins).toBe(0);
    expect(memberMember.losses).toBe(1);
    expect(memberMember.clubSinglesRating).toBeLessThan(1400);
    expect(memberMember.clubDoublesRating).toBe(1600);

    const ownerParticipant = await prisma.roomParticipant.findUniqueOrThrow({
      where: { roomId_userId: { roomId: casualRoomId, userId: ownerId } },
    });
    expect(ownerParticipant.effectiveRating).toBe(ownerMember.clubSinglesRating);

    const ownerUser = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    const memberUser = await prisma.user.findUniqueOrThrow({ where: { id: memberId } });
    expect(ownerUser.singlesRating).toBe(1100);
    expect(memberUser.singlesRating).toBe(1100);

    const globalH2h = await app.inject({
      method: "GET",
      url: "/stats/head-to-head",
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(globalH2h.statusCode).toBe(200);
    expect(globalH2h.json()).toEqual([]);

    const weeklyRes = await app.inject({
      method: "GET",
      url: "/stats/leaderboards/weekly",
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(weeklyRes.statusCode).toBe(200);
    expect(
      weeklyRes
        .json()
        .some((e: { userId: string }) => e.userId === ownerId || e.userId === memberId),
    ).toBe(false);

    const sessionRes = await app.inject({
      method: "GET",
      url: `/stats/leaderboards/session/${casualRoomId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(sessionRes.statusCode).toBe(200);
    expect(sessionRes.json()[0]).toMatchObject({ userId: ownerId, wins: 1 });

    const clubLbRes = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/leaderboard`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(clubLbRes.statusCode).toBe(200);
    expect(clubLbRes.json()[0]).toMatchObject({
      rank: 1,
      userId: ownerId,
      wins: 1,
      losses: 0,
      gamesPlayed: 1,
      clubSinglesRating: ownerMember.clubSinglesRating,
    });

    const clubH2hRes = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/head-to-head`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(clubH2hRes.statusCode).toBe(200);
    expect(clubH2hRes.json()).toEqual([
      expect.objectContaining({
        clubId,
        opponentId: memberId,
        matchType: "SINGLES",
        wins: 1,
        losses: 0,
      }),
    ]);

    const memberH2hRes = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/head-to-head`,
      headers: { authorization: `Bearer ${memberToken}` },
    });
    expect(memberH2hRes.statusCode).toBe(200);
    expect(memberH2hRes.json()[0]).toMatchObject({ wins: 0, losses: 1 });
  });

  it("updates global rankings only for ranked Club rooms and upserts global/Club H2H safely", async () => {
    const rankedRoomRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {
        name: "Ranked Club Night",
        clubId,
        preferredType: "SINGLES",
        isRanked: true,
      },
    });
    expect(rankedRoomRes.statusCode).toBe(201);
    const rankedRoom = rankedRoomRes.json();
    const joinRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { joinCode: rankedRoom.code },
    });
    expect(joinRes.statusCode).toBe(201);

    const match1 = await createLiveMatch(rankedRoom.id);
    await completeMatch(match1);
    const match2 = await createLiveMatch(rankedRoom.id);
    await completeMatch(match2);

    const ownerUser = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    const memberUser = await prisma.user.findUniqueOrThrow({ where: { id: memberId } });
    expect(ownerUser.singlesRating).toBeGreaterThan(1100);
    expect(memberUser.singlesRating).toBeLessThan(1100);

    const globalH2hRes = await app.inject({
      method: "GET",
      url: "/stats/head-to-head",
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(globalH2hRes.statusCode).toBe(200);
    expect(globalH2hRes.json()).toEqual([
      expect.objectContaining({
        opponentId: memberId,
        matchType: "SINGLES",
        wins: 2,
        losses: 0,
      }),
    ]);

    const weeklyRes = await app.inject({
      method: "GET",
      url: "/stats/leaderboards/weekly",
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(
      weeklyRes
        .json()
        .some((e: { userId: string; wins: number }) => e.userId === ownerId && e.wins === 2),
    ).toBe(true);

    const clubH2hRes = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/head-to-head`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(clubH2hRes.json()[0]).toMatchObject({ wins: 3, losses: 0 });

    const [playerAId, playerBId] = ownerId < memberId ? [ownerId, memberId] : [memberId, ownerId];
    const rows = await prisma.headToHead.findMany({
      where: { playerAId, playerBId, matchType: "SINGLES" },
    });
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.clubId === null)).toHaveLength(1);
    expect(rows.filter((r) => r.clubId === clubId)).toHaveLength(1);
  });

  it("blocks non-members from PRIVATE Club leaderboard reads", async () => {
    const privateRes = await app.inject({
      method: "POST",
      url: "/clubs",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Private Stats Club", visibility: "PRIVATE" },
    });
    expect(privateRes.statusCode).toBe(201);
    const privateClubId = privateRes.json().id;

    const forbidden = await app.inject({
      method: "GET",
      url: `/clubs/${privateClubId}/leaderboard`,
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(forbidden.statusCode).toBe(403);

    await prisma.club.delete({ where: { id: privateClubId } });
  });
});
