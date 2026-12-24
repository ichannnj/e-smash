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

describe("Club activity feed & session recap (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  const jwtSecret = "test-e2e-club-recap-secret";
  const ts = Date.now();
  const ownerAuthId = `e2e-recap-owner-${ts}`;
  const memberAuthId = `e2e-recap-member-${ts}`;
  const outsiderAuthId = `e2e-recap-outsider-${ts}`;

  let ownerToken: string;
  let memberToken: string;
  let outsiderToken: string;
  let ownerId: string;
  let memberId: string;
  let clubId: string;
  let roomId: string;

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
        username: `rc_owner_${ts}`,
        displayName: "Recap Owner",
        singlesRating: 1600,
        doublesRating: 1600,
      },
    });
    const member = await prisma.user.create({
      data: {
        supabaseAuthId: memberAuthId,
        username: `rc_member_${ts}`,
        displayName: "Recap Underdog",
        singlesRating: 1200,
        doublesRating: 1200,
      },
    });
    await prisma.user.create({
      data: {
        supabaseAuthId: outsiderAuthId,
        username: `rc_outsider_${ts}`,
        displayName: "Recap Outsider",
      },
    });
    ownerId = owner.id;
    memberId = member.id;
    ownerToken = signTestJwt(ownerAuthId, jwtSecret);
    memberToken = signTestJwt(memberAuthId, jwtSecret);
    outsiderToken = signTestJwt(outsiderAuthId, jwtSecret);

    const clubRes = await app.inject({
      method: "POST",
      url: "/clubs",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Recap Club", visibility: "PRIVATE" },
    });
    expect(clubRes.statusCode).toBe(201);
    clubId = clubRes.json().id;
    const inviteCode = clubRes.json().inviteCode as string;

    const joinClubRes = await app.inject({
      method: "POST",
      url: "/clubs/join",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { inviteCode },
    });
    expect(joinClubRes.statusCode).toBe(201);

    const roomRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Friday League Night", clubId, isRanked: false, courtCount: 1 },
    });
    expect(roomRes.statusCode).toBe(201);
    roomId = roomRes.json().id;
    const joinCode = roomRes.json().code as string;

    const joinRoomRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { joinCode },
    });
    expect(joinRoomRes.statusCode).toBe(201);

    const ownerParticipant = await prisma.roomParticipant.findUniqueOrThrow({
      where: { roomId_userId: { roomId, userId: ownerId } },
    });
    const memberParticipant = await prisma.roomParticipant.findUniqueOrThrow({
      where: { roomId_userId: { roomId, userId: memberId } },
    });
    const now = new Date();
    const match = await prisma.match.create({
      data: {
        roomId,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "LIVE",
        startedAt: now,
        players: {
          create: [
            { participantId: memberParticipant.id, userId: memberId, team: 1, ratingBefore: 1200 },
            { participantId: ownerParticipant.id, userId: ownerId, team: 2, ratingBefore: 1600 },
          ],
        },
      },
    });
    for (let seq = 0; seq < 21; seq++) {
      const res = await app.inject({
        method: "POST",
        url: `/matches/${match.id}/score`,
        headers: { authorization: `Bearer ${ownerToken}` },
        payload: { expectedSequence: seq, scoringTeam: 1 },
      });
      expect(res.statusCode).toBe(201);
    }
    const confirmRes = await app.inject({
      method: "POST",
      url: `/matches/${match.id}/confirm`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(confirmRes.statusCode).toBe(201);

    const endRes = await app.inject({
      method: "POST",
      url: `/rooms/${roomId}/end`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(endRes.statusCode).toBe(201);
  });

  afterAll(async () => {
    if (ownerId) {
      const rooms = await prisma.room.findMany({
        where: { hostUserId: ownerId },
        select: { id: true },
      });
      const roomIds = rooms.map((r) => r.id);
      if (roomIds.length > 0) {
        await prisma.matchPlayer.deleteMany({ where: { match: { roomId: { in: roomIds } } } });
        await prisma.match.deleteMany({ where: { roomId: { in: roomIds } } });
        await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
      }
      await prisma.club.deleteMany({ where: { createdByUserId: ownerId } });
    }
    await prisma.headToHead.deleteMany({
      where: {
        OR: [
          { playerAId: ownerId, playerBId: memberId },
          { playerAId: memberId, playerBId: ownerId },
        ],
      },
    });
    await prisma.user.deleteMany({
      where: { supabaseAuthId: { in: [ownerAuthId, memberAuthId, outsiderAuthId] } },
    });
    await app.close();
  });

  it("exposes a Club session activity feed", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/activity`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(res.statusCode).toBe(200);
    const events = res.json() as Array<{ type: string; roomId: string; occurredAt: string }>;
    expect(events.map((e) => e.type)).toEqual(
      expect.arrayContaining(["SESSION_CREATED", "SESSION_STARTED", "SESSION_ENDED"]),
    );
    expect(events.every((e) => e.roomId === roomId)).toBe(true);
    const times = events.map((e) => new Date(e.occurredAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));

    const outsiderRes = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/activity`,
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(outsiderRes.statusCode).toBe(403);
  });

  it("returns a structured, shareable post-session recap", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/recap/${roomId}`,
      headers: { authorization: `Bearer ${memberToken}` },
    });
    expect(res.statusCode).toBe(200);
    const recap = res.json();

    expect(recap.room).toMatchObject({
      id: roomId,
      name: "Friday League Night",
      matchCount: 1,
      participantCount: 2,
      status: "ENDED",
    });
    expect(recap.topWinners[0]).toMatchObject({
      userId: memberId,
      displayName: "Recap Underdog",
      wins: 1,
      losses: 0,
      gamesPlayed: 1,
    });
    expect(recap.ratingMovers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: memberId, delta: expect.any(Number) }),
        expect.objectContaining({ userId: ownerId, delta: expect.any(Number) }),
      ]),
    );
    expect(
      recap.ratingMovers.find((m: { userId: string }) => m.userId === memberId).delta,
    ).toBeGreaterThan(0);
    expect(recap.notableUpsets).toHaveLength(1);
    expect(recap.notableUpsets[0]).toMatchObject({
      matchType: "SINGLES",
      winners: ["Recap Underdog"],
      losers: ["Recap Owner"],
      ratingGap: 400,
    });
    expect(recap.shareText).toContain("Recap Club");
    expect(recap.shareText).toContain("Friday League Night");
    expect(recap.shareText).toContain("Top winners");
    expect(recap.shareText).toContain("Upset");

    const outsiderRes = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/recap/${roomId}`,
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(outsiderRes.statusCode).toBe(403);

    const missingRoomRes = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/recap/00000000-0000-0000-0000-000000000000`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(missingRoomRes.statusCode).toBe(404);
  });
});
