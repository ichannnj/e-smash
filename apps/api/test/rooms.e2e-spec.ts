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
});
