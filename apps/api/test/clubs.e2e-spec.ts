import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { createHmac } from "crypto";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";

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

describe("Clubs (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  const jwtSecret = "test-e2e-clubs-secret";
  const ts = Date.now();
  const ownerAuthId = `e2e-club-owner-${ts}`;
  const memberAuthId = `e2e-club-member-${ts}`;
  const outsiderAuthId = `e2e-club-outsider-${ts}`;

  let ownerToken: string;
  let memberToken: string;
  let outsiderToken: string;

  let publicClubId: string;
  let privateClubId: string;
  let privateInviteCode: string;
  let privateRoomCode: string;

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
        { supabaseAuthId: ownerAuthId, username: `c_owner_${ts}`, displayName: "Club Owner" },
        { supabaseAuthId: memberAuthId, username: `c_member_${ts}`, displayName: "Club Member" },
        {
          supabaseAuthId: outsiderAuthId,
          username: `c_outsider_${ts}`,
          displayName: "Club Outsider",
        },
      ],
    });

    ownerToken = signTestJwt(ownerAuthId, jwtSecret);
    memberToken = signTestJwt(memberAuthId, jwtSecret);
    outsiderToken = signTestJwt(outsiderAuthId, jwtSecret);
  });

  afterAll(async () => {
    await prisma.room.deleteMany({
      where: { clubId: { in: [publicClubId, privateClubId].filter(Boolean) } },
    });
    await prisma.club.deleteMany({
      where: { id: { in: [publicClubId, privateClubId].filter(Boolean) } },
    });
    await prisma.user.deleteMany({
      where: { supabaseAuthId: { in: [ownerAuthId, memberAuthId, outsiderAuthId] } },
    });
    await app.close();
  });

  it("creates PUBLIC and PRIVATE clubs and hides PRIVATE clubs from non-members", async () => {
    const pubRes = await app.inject({
      method: "POST",
      url: "/clubs",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Public Smashers", visibility: "PUBLIC" },
    });
    expect(pubRes.statusCode).toBe(201);
    const pubBody = pubRes.json();
    publicClubId = pubBody.id;
    expect(pubBody.inviteCode).toHaveLength(6);

    const privRes = await app.inject({
      method: "POST",
      url: "/clubs",
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { name: "Secret Shuttlers", visibility: "PRIVATE", allowMembersToHost: false },
    });
    expect(privRes.statusCode).toBe(201);
    const privBody = privRes.json();
    privateClubId = privBody.id;
    privateInviteCode = privBody.inviteCode;

    const listRes = await app.inject({
      method: "GET",
      url: "/clubs",
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    const listBody = listRes.json();
    expect(listBody.discoverClubs.some((c: { id: string }) => c.id === publicClubId)).toBe(true);
    expect(listBody.discoverClubs.some((c: { id: string }) => c.id === privateClubId)).toBe(false);

    const forbiddenDetail = await app.inject({
      method: "GET",
      url: `/clubs/${privateClubId}`,
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(forbiddenDetail.statusCode).toBe(403);
  });

  it("allows joining PRIVATE club by inviteCode and enforces role-based Room hosting", async () => {
    const joinRes = await app.inject({
      method: "POST",
      url: "/clubs/join",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { inviteCode: privateInviteCode },
    });
    expect(joinRes.statusCode).toBe(201);
    const detail = joinRes.json();
    expect(detail.id).toBe(privateClubId);
    expect(detail.myMembership.role).toBe("MEMBER");

    // MEMBER cannot host when allowMembersToHost is false
    const memberHostRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { name: "Unauthorized Club Room", clubId: privateClubId },
    });
    expect(memberHostRes.statusCode).toBe(403);

    // OWNER promotes MEMBER to ADMIN
    const promoteRes = await app.inject({
      method: "PATCH",
      url: `/clubs/${privateClubId}/members/${detail.myMembership.id}/role`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { role: "ADMIN" },
    });
    expect(promoteRes.statusCode).toBe(200);
    expect(promoteRes.json().role).toBe("ADMIN");

    // ADMIN can host a room in the club
    const adminHostRes = await app.inject({
      method: "POST",
      url: "/rooms",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { name: "Friday Club Night", clubId: privateClubId, courtCount: 2 },
    });
    expect(adminHostRes.statusCode).toBe(201);
    const roomBody = adminHostRes.json();
    expect(roomBody.clubId).toBe(privateClubId);
    privateRoomCode = roomBody.code;

    // Non-member cannot join PRIVATE club's room
    const outsiderJoinRoom = await app.inject({
      method: "POST",
      url: "/rooms/join",
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: { joinCode: privateRoomCode },
    });
    expect(outsiderJoinRoom.statusCode).toBe(403);
  });

  it("blocks sole OWNER from leaving and preserves ClubMember stats on soft leave/rejoin", async () => {
    const ownerLeaveRes = await app.inject({
      method: "POST",
      url: `/clubs/${privateClubId}/leave`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(ownerLeaveRes.statusCode).toBe(400);

    // Seed cumulative stats on member's ClubMember record
    const memberUser = await prisma.user.findUniqueOrThrow({
      where: { supabaseAuthId: memberAuthId },
    });
    await prisma.clubMember.update({
      where: { clubId_userId: { clubId: privateClubId, userId: memberUser.id } },
      data: { gamesPlayed: 12, wins: 8, losses: 4 },
    });

    const leaveRes = await app.inject({
      method: "POST",
      url: `/clubs/${privateClubId}/leave`,
      headers: { authorization: `Bearer ${memberToken}` },
    });
    expect(leaveRes.statusCode).toBe(201);
    expect(leaveRes.json().status).toBe("LEFT");

    const rejoinRes = await app.inject({
      method: "POST",
      url: "/clubs/join",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { inviteCode: privateInviteCode },
    });
    expect(rejoinRes.statusCode).toBe(201);
    const rejoined = rejoinRes.json().myMembership;
    expect(rejoined.status).toBe("ACTIVE");
    expect(rejoined.gamesPlayed).toBe(12);
    expect(rejoined.wins).toBe(8);
    expect(rejoined.losses).toBe(4);
  });
});
