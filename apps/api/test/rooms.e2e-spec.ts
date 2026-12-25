import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { createHmac } from "crypto";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { RoomsGateway } from "../src/rooms/rooms.gateway";

function signTestJwt(sub: string, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

describe("Rooms (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  const jwtSecret = "test-e2e-secret";
  const hostAuthId = `e2e-host-${Date.now()}`;
  const playerAuthId = `e2e-player-${Date.now()}`;

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = jwtSecret;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
    await prisma.user.createMany({
      data: [
        {
          supabaseAuthId: hostAuthId,
          username: `host_${Date.now()}`,
          displayName: "Host User",
        },
        {
          supabaseAuthId: playerAuthId,
          username: `player_${Date.now()}`,
          displayName: "Player User",
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { supabaseAuthId: { in: [hostAuthId, playerAuthId] } },
    });
    await app.close();
  });

  it("creates a room, joins via 6-char code, adds a court, and delegates CO_QM", async () => {
    const hostToken = signTestJwt(hostAuthId, jwtSecret);
    const playerToken = signTestJwt(playerAuthId, jwtSecret);

    const createRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { name: "E2E Smash", courtCount: 2 },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(created.courts).toHaveLength(2);
    expect(created.participants).toHaveLength(1);
    expect(created.participants[0].role).toBe("HOST_QM");

    const joinRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { joinCode: created.code },
    });
    expect(joinRes.statusCode).toBe(201);
    const joined = joinRes.json();
    expect(joined.participants).toHaveLength(2);

    const playerParticipant = joined.participants.find(
      (p: { role: string }) => p.role === "PLAYER",
    );
    expect(playerParticipant).toBeDefined();

    const addCourtRes = await app.inject({
      method: "POST",
      url: `/rooms/${created.id}/courts`,
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { label: "VIP Court" },
    });
    expect(addCourtRes.statusCode).toBe(201);
    expect(addCourtRes.json().courts).toHaveLength(3);

    const delegateRes = await app.inject({
      method: "PATCH",
      url: `/rooms/${created.id}/participants/${playerParticipant.id}/role`,
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { role: "CO_QM" },
    });
    expect(delegateRes.statusCode).toBe(200);
    const updatedPlayer = delegateRes
      .json()
      .participants.find((p: { id: string }) => p.id === playerParticipant.id);
    expect(updatedPlayer.role).toBe("CO_QM");

    await prisma.room.delete({ where: { id: created.id } });
  });

  it("enforces PRIVATE room visibility on listings, snapshots, and WebSocket room:join", async () => {
    const hostToken = signTestJwt(hostAuthId, jwtSecret);
    const playerToken = signTestJwt(playerAuthId, jwtSecret);
    const createRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { name: "Private Smash", courtCount: 1, visibility: "PRIVATE" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.visibility).toBe("PRIVATE");

    // Non-participant cannot see PRIVATE room in listings
    const listRes = await app.inject({
      method: "GET",
      url: "/rooms",
      headers: { authorization: `Bearer ${playerToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().some((r: { id: string }) => r.id === created.id)).toBe(false);

    // Non-participant gets 403 on snapshot read
    const snapshotForbidden = await app.inject({
      method: "GET",
      url: `/rooms/${created.id}`,
      headers: { authorization: `Bearer ${playerToken}` },
    });
    expect(snapshotForbidden.statusCode).toBe(403);

    // Non-participant is rejected by RoomsGateway room:join
    const gateway = app.get(RoomsGateway);
    const mockJoin = jest.fn().mockResolvedValue(undefined);
    await expect(
      gateway.handleJoinRoom(
        { handshake: { auth: { token: playerToken }, headers: {} }, join: mockJoin } as never,
        { roomId: created.id },
      ),
    ).rejects.toThrow("Private room access denied");
    expect(mockJoin).not.toHaveBeenCalled();

    // Host (participant) can join via RoomsGateway
    await expect(
      gateway.handleJoinRoom(
        { handshake: { auth: { token: hostToken }, headers: {} }, join: mockJoin } as never,
        { roomId: created.id },
      ),
    ).resolves.toEqual({ joined: `room:${created.id}` });
    expect(mockJoin).toHaveBeenCalledWith(`room:${created.id}`);

    await prisma.room.delete({ where: { id: created.id } });
  });

  it("transitions OPEN -> ACTIVE on first match launch, allows ACTIVE joins, and rejects ENDED", async () => {
    const hostToken = signTestJwt(hostAuthId, jwtSecret);
    const playerToken = signTestJwt(playerAuthId, jwtSecret);
    const createRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { name: "Active Room Test", courtCount: 1, preferredType: "SINGLES" },
    });
    expect(createRes.statusCode).toBe(201);
    const room = createRes.json();
    expect(room.status).toBe("OPEN");

    // Create an UP_NEXT match and launch it onto Court 1
    const hostParticipant = room.participants[0];
    const guestParticipant = await prisma.roomParticipant.create({
      data: {
        roomId: room.id,
        guestName: "Guest Opponent",
        effectiveRating: 1200,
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
            {
              participantId: hostParticipant.id,
              userId: hostParticipant.userId,
              team: 1,
              ratingBefore: 1200,
            },
            { participantId: guestParticipant.id, team: 2, ratingBefore: 1200 },
          ],
        },
      },
    });

    const launchRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/courts/${room.courts[0].id}/launch`,
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { matchId: match.id },
    });
    expect(launchRes.statusCode).toBe(201);
    expect(launchRes.json().status).toBe("ACTIVE");

    // Latecomer can join ACTIVE room via 6-char code
    const lateJoinRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { joinCode: room.code },
    });
    expect(lateJoinRes.statusCode).toBe(201);
    expect(lateJoinRes.json().participants).toHaveLength(3);

    // End room and verify ENDED room rejects joins
    const endRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/end`,
      headers: { authorization: `Bearer ${hostToken}` },
    });
    expect(endRes.statusCode).toBe(201);

    const endedJoinRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { joinCode: room.code },
    });
    expect(endedJoinRes.statusCode).toBe(400);

    await prisma.matchPlayer.deleteMany({ where: { match: { roomId: room.id } } });
    await prisma.match.deleteMany({ where: { roomId: room.id } });
    await prisma.room.delete({ where: { id: room.id } });
  });

  it("handles mid-session leave, rejoin, ON_DECK cancellation, PLAYING rejection, and HOST_QM CO_QM guard", async () => {
    const hostToken = signTestJwt(hostAuthId, jwtSecret);
    const playerToken = signTestJwt(playerAuthId, jwtSecret);

    const createRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { name: "Leave & Rejoin Room", preferredType: "SINGLES" },
    });
    expect(createRes.statusCode).toBe(201);
    const room = createRes.json();

    // Player joins
    const joinRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { joinCode: room.code },
    });
    expect(joinRes.statusCode).toBe(201);

    const playerParticipant = joinRes
      .json()
      .participants.find(
        (p: { user: { id: string } }) => p.user.id !== room.participants[0].user.id,
      );
    const hostUserId = room.participants[0].user.id;
    const playerUserId = playerParticipant.user.id;

    // Seed session stats to verify preservation
    await prisma.roomParticipant.update({
      where: { id: playerParticipant.id },
      data: { gamesPlayed: 3, sessionWins: 2, sessionLosses: 1 },
    });

    // 1. HOST_QM cannot leave without an active CO_QM
    const hostLeaveBlocked = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/leave`,
      headers: { authorization: `Bearer ${hostToken}` },
    });
    expect(hostLeaveBlocked.statusCode).toBe(400);

    // 2. Player leaves while WAITING -> LEFT, stats preserved
    const playerLeaveRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/leave`,
      headers: { authorization: `Bearer ${playerToken}` },
    });
    expect(playerLeaveRes.statusCode).toBe(201);
    const leftParticipant = playerLeaveRes
      .json()
      .participants.find((p: { user: { id: string } }) => p.user.id === playerUserId);
    expect(leftParticipant.queueStatus).toBe("LEFT");
    expect(leftParticipant.gamesPlayed).toBe(3);
    expect(leftParticipant.sessionWins).toBe(2);
    expect(leftParticipant.sessionLosses).toBe(1);

    // 3. Player rejoins -> WAITING with updated queuedSince, stats preserved
    const rejoinRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { joinCode: room.code },
    });
    expect(rejoinRes.statusCode).toBe(201);
    const rejoinedParticipant = rejoinRes
      .json()
      .participants.find((p: { user: { id: string } }) => p.user.id === playerUserId);
    expect(rejoinedParticipant.queueStatus).toBe("WAITING");
    expect(rejoinedParticipant.gamesPlayed).toBe(3);
    expect(rejoinedParticipant.sessionWins).toBe(2);
    expect(rejoinedParticipant.sessionLosses).toBe(1);
    expect(new Date(rejoinedParticipant.queuedSince).getTime()).toBeGreaterThanOrEqual(
      new Date(leftParticipant.queuedSince).getTime(),
    );

    // 4. Leaving while ON_DECK cancels UP_NEXT match and restores other player to WAITING
    const hostParticipant = rejoinRes
      .json()
      .participants.find((p: { user: { id: string } }) => p.user.id === hostUserId);
    const originalHostQueuedSince = hostParticipant.queuedSince;

    const upNextMatch = await prisma.match.create({
      data: {
        roomId: room.id,
        matchType: "SINGLES",
        format: "SINGLE_SET_21",
        status: "UP_NEXT",
        players: {
          create: [
            { userId: hostUserId, participantId: hostParticipant.id, team: 1, ratingBefore: 1200 },
            {
              userId: playerUserId,
              participantId: playerParticipant.id,
              team: 2,
              ratingBefore: 1200,
            },
          ],
        },
      },
    });
    await prisma.roomParticipant.updateMany({
      where: { roomId: room.id },
      data: { queueStatus: "ON_DECK" },
    });

    const onDeckLeaveRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/leave`,
      headers: { authorization: `Bearer ${playerToken}` },
    });
    expect(onDeckLeaveRes.statusCode).toBe(201);

    const cancelledMatch = await prisma.match.findUnique({ where: { id: upNextMatch.id } });
    expect(cancelledMatch?.status).toBe("CANCELLED");

    const restoredHost = onDeckLeaveRes
      .json()
      .participants.find((p: { user: { id: string } }) => p.user.id === hostUserId);
    expect(restoredHost.queueStatus).toBe("WAITING");
    expect(restoredHost.queuedSince).toBe(originalHostQueuedSince);

    // 5. Leaving while PLAYING is rejected
    await prisma.roomParticipant.update({
      where: { id: hostParticipant.id },
      data: { queueStatus: "PLAYING" },
    });
    const playingLeaveRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/leave`,
      headers: { authorization: `Bearer ${hostToken}` },
    });
    expect(playingLeaveRes.statusCode).toBe(400);

    // 6. Delegate CO_QM to player (after rejoin) -> HOST_QM can now leave
    await prisma.roomParticipant.update({
      where: { id: hostParticipant.id },
      data: { queueStatus: "WAITING" },
    });
    await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { joinCode: room.code },
    });
    const delegateRes = await app.inject({
      method: "PATCH",
      url: `/rooms/${room.id}/participants/${playerParticipant.id}/role`,
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { role: "CO_QM" },
    });
    expect(delegateRes.statusCode).toBe(200);

    const hostLeaveAllowed = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/leave`,
      headers: { authorization: `Bearer ${hostToken}` },
    });
    expect(hostLeaveAllowed.statusCode).toBe(201);
    const leftHost = hostLeaveAllowed
      .json()
      .participants.find((p: { user: { id: string } }) => p.user.id === hostUserId);
    expect(leftHost.queueStatus).toBe("LEFT");

    await prisma.matchPlayer.deleteMany({ where: { match: { roomId: room.id } } });
    await prisma.match.deleteMany({ where: { roomId: room.id } });
    await prisma.room.delete({ where: { id: room.id } });
  });

  it("revokes CO_QM permissions on leaveRoom, demotes on rejoin, and validates/rate-limits /rooms/join", async () => {
    const hostToken = signTestJwt(hostAuthId, jwtSecret);
    const coQmAuthId = `e2e-coqm-${Date.now()}`;
    const coQmUser = await prisma.user.create({
      data: {
        supabaseAuthId: coQmAuthId,
        username: coQmAuthId,
        displayName: "E2E Ex-CO_QM",
      },
    });
    const coQmToken = signTestJwt(coQmAuthId, jwtSecret);
    const coQmUserId = coQmUser.id;

    // Malformed /rooms/join payloads return 400 Bad Request
    for (const badPayload of [{}, { code: "SMASH7" }, { joinCode: 123 }]) {
      const badRes = await app.inject({
        method: "POST",
        url: "/rooms/join",
        headers: { authorization: `Bearer ${coQmToken}` },
        payload: badPayload,
      });
      expect(badRes.statusCode).toBe(400);
    }

    const createRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { name: "Ex-CO_QM Room" },
    });
    expect(createRes.statusCode).toBe(201);
    const room = createRes.json();

    const joinRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${coQmToken}` },
      payload: { joinCode: room.code },
    });
    expect(joinRes.statusCode).toBe(201);
    const coQmParticipant = joinRes
      .json()
      .participants.find((p: { user: { id: string } }) => p.user.id === coQmUserId);

    // Promote to CO_QM, then leaveRoom
    const promoteRes = await app.inject({
      method: "PATCH",
      url: `/rooms/${room.id}/participants/${coQmParticipant.id}/role`,
      headers: { authorization: `Bearer ${hostToken}` },
      payload: { role: "CO_QM" },
    });
    expect(promoteRes.statusCode).toBe(200);

    const leaveRes = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/leave`,
      headers: { authorization: `Bearer ${coQmToken}` },
    });
    expect(leaveRes.statusCode).toBe(201);

    // Ex-CO_QM receives 403 on QM and participant endpoints
    const addCourtAfterLeave = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/courts`,
      headers: { authorization: `Bearer ${coQmToken}` },
      payload: { label: "Rogue Court" },
    });
    expect(addCourtAfterLeave.statusCode).toBe(403);

    const addGuestAfterLeave = await app.inject({
      method: "POST",
      url: `/rooms/${room.id}/guests`,
      headers: { authorization: `Bearer ${coQmToken}` },
      payload: { guestName: "Rogue Guest" },
    });
    expect(addGuestAfterLeave.statusCode).toBe(403);

    const updateAfterLeave = await app.inject({
      method: "PATCH",
      url: `/rooms/${room.id}`,
      headers: { authorization: `Bearer ${coQmToken}` },
      payload: { name: "Hijacked" },
    });
    expect(updateAfterLeave.statusCode).toBe(403);

    const queueAfterLeave = await app.inject({
      method: "GET",
      url: `/rooms/${room.id}/queue`,
      headers: { authorization: `Bearer ${coQmToken}` },
    });
    expect(queueAfterLeave.statusCode).toBe(403);

    // Rejoining restores PLAYER role (not CO_QM)
    const rejoinRes = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${coQmToken}` },
      payload: { joinCode: room.code },
    });
    expect(rejoinRes.statusCode).toBe(201);
    const rejoined = rejoinRes
      .json()
      .participants.find((p: { user: { id: string } }) => p.user.id === coQmUserId);
    expect(rejoined.role).toBe("PLAYER");

    // Rate limit on POST /rooms/join (10/60s -> 11th returns 429 with Retry-After)
    const rateUserToken = signTestJwt(`rate-limit-${Date.now()}`, jwtSecret);
    let lastStatus = 0;
    let retryAfter: string | undefined;
    for (let i = 0; i < 12; i++) {
      const res = await app.inject({
        method: "POST",
        url: "/rooms/join",
        headers: { authorization: `Bearer ${rateUserToken}` },
        payload: { joinCode: "NOPE00" },
      });
      lastStatus = res.statusCode;
      if (res.statusCode === 429) {
        retryAfter = res.headers["retry-after"] as string | undefined;
        break;
      }
    }
    expect(lastStatus).toBe(429);
    expect(Number(retryAfter)).toBeGreaterThan(0);

    await prisma.room.delete({ where: { id: room.id } });
    await prisma.user.delete({ where: { id: coQmUserId } });
  });
});
