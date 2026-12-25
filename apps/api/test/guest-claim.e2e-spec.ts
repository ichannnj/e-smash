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

describe("Session leaderboard, guest claim & backfill (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  const jwtSecret = "test-e2e-guest-claim-secret";
  const ts = Date.now();
  const ownerAuthId = `e2e-gc-owner-${ts}`;
  const claimantAuthId = `e2e-gc-claimant-${ts}`;
  const secondClaimantAuthId = `e2e-gc-claimant2-${ts}`;

  let ownerToken: string;
  let claimantToken: string;
  let secondClaimantToken: string;
  let ownerId: string;
  let claimantId: string;
  let secondClaimantId: string;
  let clubId: string;
  let casualRoomId: string;
  let rankedRoomId: string;

  async function createCompletedMatch(
    roomId: string,
    winnerParticipantId: string,
    loserParticipantId: string,
    winnerRating: number,
    loserRating: number,
  ): Promise<string> {
    const winner = await prisma.roomParticipant.findUniqueOrThrow({
      where: { id: winnerParticipantId },
    });
    const loser = await prisma.roomParticipant.findUniqueOrThrow({
      where: { id: loserParticipantId },
    });
    const match = await prisma.match.create({
      data: {
        roomId,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "LIVE",
        startedAt: new Date(),
        players: {
          create: [
            {
              participantId: winner.id,
              userId: winner.userId,
              team: 1,
              ratingBefore: winnerRating,
            },
            {
              participantId: loser.id,
              userId: loser.userId,
              team: 2,
              ratingBefore: loserRating,
            },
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
    return match.id;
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
        username: `gc_owner_${ts}`,
        displayName: "Guest Claim Owner",
        singlesRating: 1400,
        doublesRating: 1400,
      },
    });
    const claimant = await prisma.user.create({
      data: {
        supabaseAuthId: claimantAuthId,
        username: `gc_claimant_${ts}`,
        displayName: "Claimant One",
        singlesRating: 1300,
        doublesRating: 1300,
      },
    });
    const secondClaimant = await prisma.user.create({
      data: {
        supabaseAuthId: secondClaimantAuthId,
        username: `gc_claimant2_${ts}`,
        displayName: "Claimant Two",
        singlesRating: 1350,
        doublesRating: 1350,
      },
    });
    ownerId = owner.id;
    claimantId = claimant.id;
    secondClaimantId = secondClaimant.id;
    ownerToken = signTestJwt(ownerAuthId, jwtSecret);
    claimantToken = signTestJwt(claimantAuthId, jwtSecret);
    secondClaimantToken = signTestJwt(secondClaimantAuthId, jwtSecret);

    const clubRes = await app.inject({
      method: "POST",
      url: "/clubs",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Guest Claim Club", visibility: "PUBLIC" },
    });
    expect(clubRes.statusCode).toBe(201);
    clubId = clubRes.json().id;

    const casualRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Casual Club Night", clubId, isRanked: false, courtCount: 1 },
    });
    expect(casualRes.statusCode).toBe(201);
    casualRoomId = casualRes.json().id;

    const rankedRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Ranked Club Night", clubId, isRanked: true, courtCount: 1 },
    });
    expect(rankedRes.statusCode).toBe(201);
    rankedRoomId = rankedRes.json().id;
  });

  afterAll(async () => {
    const userIds = [ownerId, claimantId, secondClaimantId].filter(Boolean);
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
      where: { OR: [{ playerAId: { in: userIds } }, { playerBId: { in: userIds } }] },
    });
    await prisma.user.deleteMany({
      where: {
        supabaseAuthId: {
          in: [ownerAuthId, claimantAuthId, secondClaimantAuthId],
        },
      },
    });
    await app.close();
  });

  it("shows Walk-in Guests on the session leaderboard and backfills unranked Club stats on claim", async () => {
    const addGuestRes = await app.inject({
      method: "POST",
      url: `/rooms/${casualRoomId}/guests`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { guestName: "Walk-in Sam", skillTier: "INTERMEDIATE" },
    });
    expect(addGuestRes.statusCode).toBe(201);
    const claimCode = addGuestRes.json().claimCode as string;
    expect(claimCode).toHaveLength(8);
    expect(addGuestRes.json().snapshot.participants[0].guestClaimCode).toBeUndefined();
    const guestParticipantId = addGuestRes.json().participant.id as string;
    const ownerParticipant = await prisma.roomParticipant.findUniqueOrThrow({
      where: { roomId_userId: { roomId: casualRoomId, userId: ownerId } },
    });

    await createCompletedMatch(casualRoomId, ownerParticipant.id, guestParticipantId, 1400, 1200);

    const preClaimLb = await app.inject({
      method: "GET",
      url: `/stats/leaderboards/session/${casualRoomId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(preClaimLb.statusCode).toBe(200);
    expect(preClaimLb.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: ownerId, wins: 1, rank: 1 }),
        expect.objectContaining({
          participantId: guestParticipantId,
          userId: null,
          guestName: "Walk-in Sam",
          displayName: "Walk-in Sam",
          isGuest: true,
          wins: 0,
          losses: 1,
        }),
      ]),
    );

    const claimRes = await app.inject({
      method: "POST",
      url: "/auth/claim-guest",
      headers: { authorization: `Bearer ${claimantToken}` },
      payload: { guestClaimCode: claimCode },
    });
    expect(claimRes.statusCode).toBe(201);
    expect(claimRes.json().summary).toMatchObject({
      matchesBackfilled: 1,
      clubHeadToHeads: 1,
      globalHeadToHeads: 0,
      weeklyWins: 0,
    });
    expect(claimRes.json().participant).toMatchObject({
      id: guestParticipantId,
      userId: claimantId,
      guestClaimCode: null,
      user: expect.objectContaining({ id: claimantId, displayName: "Claimant One" }),
    });

    const attachedMatchPlayer = await prisma.matchPlayer.findFirstOrThrow({
      where: { participantId: guestParticipantId },
    });
    expect(attachedMatchPlayer.userId).toBe(claimantId);
    expect(attachedMatchPlayer.ratingDelta).toBeLessThan(0);

    const member = await prisma.clubMember.findUniqueOrThrow({
      where: { clubId_userId: { clubId, userId: claimantId } },
    });
    expect(member.gamesPlayed).toBe(1);
    expect(member.losses).toBe(1);
    expect(member.clubSinglesRating).toBeLessThan(1300);
    expect(member.status).toBe("ACTIVE");

    const claimantUser = await prisma.user.findUniqueOrThrow({ where: { id: claimantId } });
    expect(claimantUser.singlesRating).toBe(1300);
    const ownerUser = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    expect(ownerUser.singlesRating).toBe(1400);

    const clubH2h = await app.inject({
      method: "GET",
      url: `/clubs/${clubId}/head-to-head`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(clubH2h.statusCode).toBe(200);
    expect(clubH2h.json()).toEqual([
      expect.objectContaining({ opponentId: claimantId, matchType: "SINGLES", wins: 1, losses: 0 }),
    ]);

    const postClaimLb = await app.inject({
      method: "GET",
      url: `/stats/leaderboards/session/${casualRoomId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(postClaimLb.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          participantId: guestParticipantId,
          userId: claimantId,
          displayName: "Claimant One",
          isGuest: false,
        }),
      ]),
    );

    const repeatedClaim = await app.inject({
      method: "POST",
      url: "/auth/claim-guest",
      headers: { authorization: `Bearer ${secondClaimantToken}` },
      payload: { guestClaimCode: claimCode },
    });
    expect(repeatedClaim.statusCode).toBe(404);
  });

  it("backfills ranked global ratings, H2H and weekly leaderboard when the room isRanked", async () => {
    const addGuestRes = await app.inject({
      method: "POST",
      url: `/rooms/${rankedRoomId}/guests`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { guestName: "Ranked Guest", skillTier: "INTERMEDIATE" },
    });
    expect(addGuestRes.statusCode).toBe(201);
    const claimCode = addGuestRes.json().claimCode as string;
    const guestParticipantId = addGuestRes.json().participant.id as string;
    const ownerParticipant = await prisma.roomParticipant.findUniqueOrThrow({
      where: { roomId_userId: { roomId: rankedRoomId, userId: ownerId } },
    });

    await createCompletedMatch(rankedRoomId, guestParticipantId, ownerParticipant.id, 1200, 1400);

    const claimRes = await app.inject({
      method: "POST",
      url: "/auth/claim-guest",
      headers: { authorization: `Bearer ${secondClaimantToken}` },
      payload: { guestClaimCode: claimCode },
    });
    expect(claimRes.statusCode).toBe(201);
    expect(claimRes.json().summary).toMatchObject({
      matchesBackfilled: 1,
      globalHeadToHeads: 1,
      weeklyWins: 1,
    });

    const claimant = await prisma.user.findUniqueOrThrow({ where: { id: secondClaimantId } });
    expect(claimant.singlesRating).toBeGreaterThan(1350);

    const globalH2h = await app.inject({
      method: "GET",
      url: "/stats/head-to-head",
      headers: { authorization: `Bearer ${secondClaimantToken}` },
    });
    expect(globalH2h.statusCode).toBe(200);
    expect(globalH2h.json()).toEqual([
      expect.objectContaining({ opponentId: ownerId, matchType: "SINGLES", wins: 1, losses: 0 }),
    ]);

    const weekly = await app.inject({
      method: "GET",
      url: "/stats/leaderboards/weekly",
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(weekly.statusCode).toBe(200);
    expect(weekly.json()).toEqual(
      expect.arrayContaining([expect.objectContaining({ userId: secondClaimantId, wins: 1 })]),
    );

    const member = await prisma.clubMember.findUniqueOrThrow({
      where: { clubId_userId: { clubId, userId: secondClaimantId } },
    });
    expect(member.wins).toBe(1);
    expect(member.clubSinglesRating).toBeGreaterThan(1350);
  });

  it("strips guestClaimCode from queue payloads, lets QM rotate it, and blocks non-member claim in PRIVATE club", async () => {
    const privClubRes = await app.inject({
      method: "POST",
      url: "/clubs",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Private Guest Club", visibility: "PRIVATE" },
    });
    expect(privClubRes.statusCode).toBe(201);
    const privClub = privClubRes.json();

    const privRoomRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Private Guest Room", clubId: privClub.id, courtCount: 1 },
    });
    expect(privRoomRes.statusCode).toBe(201);
    const privRoomId = privRoomRes.json().id;

    const addGuestRes = await app.inject({
      method: "POST",
      url: `/rooms/${privRoomId}/guests`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { guestName: "Secret Guest" },
    });
    expect(addGuestRes.statusCode).toBe(201);
    const guestId = addGuestRes.json().participant.id;
    const initialCode = addGuestRes.json().claimCode;

    // Queue & room snapshot never expose guestClaimCode
    const queueRes = await app.inject({
      method: "GET",
      url: `/rooms/${privRoomId}/queue`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(queueRes.statusCode).toBe(200);
    const guestRow = queueRes.json().participants.find((p: { id: string }) => p.id === guestId);
    expect(guestRow.guestClaimCode).toBeUndefined();

    // Non-member cannot claim guest in PRIVATE club, and code remains intact
    const outsiderClaim = await app.inject({
      method: "POST",
      url: "/auth/claim-guest",
      headers: { authorization: `Bearer ${claimantToken}` },
      payload: { guestClaimCode: initialCode },
    });
    expect(outsiderClaim.statusCode).toBe(403);

    // QM can retrieve and rotate the claim code; old code is rejected
    const getCodeRes = await app.inject({
      method: "GET",
      url: `/rooms/${privRoomId}/guests/${guestId}/claim-code`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(getCodeRes.statusCode).toBe(200);
    expect(getCodeRes.json().guestClaimCode).toBe(initialCode);

    const rotateRes = await app.inject({
      method: "POST",
      url: `/rooms/${privRoomId}/guests/${guestId}/rotate-claim-code`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(rotateRes.statusCode).toBe(201);
    const rotatedCode = rotateRes.json().guestClaimCode;
    expect(rotatedCode).toBeTruthy();
    expect(rotatedCode).not.toBe(initialCode);

    // Join private club first, then old code is 404 and rotated code succeeds
    const joinClubRes = await app.inject({
      method: "POST",
      url: "/clubs/join",
      headers: { authorization: `Bearer ${claimantToken}` },
      payload: { inviteCode: privClub.inviteCode },
    });
    expect(joinClubRes.statusCode).toBe(201);

    const oldClaimRes = await app.inject({
      method: "POST",
      url: "/auth/claim-guest",
      headers: { authorization: `Bearer ${claimantToken}` },
      payload: { guestClaimCode: initialCode },
    });
    expect(oldClaimRes.statusCode).toBe(404);

    const validClaimRes = await app.inject({
      method: "POST",
      url: "/auth/claim-guest",
      headers: { authorization: `Bearer ${claimantToken}` },
      payload: { guestClaimCode: rotatedCode },
    });
    expect(validClaimRes.statusCode).toBe(201);
  });
});
