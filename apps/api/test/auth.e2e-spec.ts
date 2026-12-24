import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { createHmac } from "crypto";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";

function signTestJwt(sub: string, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 300 }),
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

describe("AuthController (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  const secret = process.env.SUPABASE_JWT_SECRET as string;
  const supaId = `e2e-supa-${Date.now()}`;
  const duplicateSupaId = `e2e-supa-dup-${Date.now()}`;
  const username = `smash_${Date.now()}`;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { supabaseAuthId: { in: [supaId, duplicateSupaId] } },
    });
    await app.close();
  });

  it("GET /auth/me returns 401 without Bearer token", async () => {
    await request(app.getHttpServer()).get("/auth/me").expect(401);
  });

  it("GET /auth/me returns 404 before onboarding", async () => {
    const token = signTestJwt(supaId, secret);
    await request(app.getHttpServer())
      .get("/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(404);
  });

  it("POST /auth/onboarding seeds SkillTier rating, stores avatar, and GET /auth/me returns user", async () => {
    const token = signTestJwt(supaId, secret);
    const avatarUrl = "https://example.com/avatar.png";

    const onboardRes = await request(app.getHttpServer())
      .post("/auth/onboarding")
      .set("Authorization", `Bearer ${token}`)
      .send({
        username,
        displayName: "Lin Dan",
        skillTier: "PRO",
        avatarUrl,
      })
      .expect(201);

    expect(onboardRes.body.doublesRating).toBe(1700);
    expect(onboardRes.body.skillTier).toBe("PRO");
    expect(onboardRes.body.avatarUrl).toBe(avatarUrl);

    const meRes = await request(app.getHttpServer())
      .get("/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(meRes.body.supabaseAuthId).toBe(supaId);
  });

  it("returns 409 Conflict when another user claims an existing username", async () => {
    const token = signTestJwt(duplicateSupaId, secret);

    const res = await request(app.getHttpServer())
      .post("/auth/onboarding")
      .set("Authorization", `Bearer ${token}`)
      .send({ username, displayName: "Duplicate", skillTier: "BEGINNER" })
      .expect(409);

    expect(res.body.message).toBe("Username is already taken");
  });

  it("does not reset ratings or skill tier when onboarding is submitted again", async () => {
    const token = signTestJwt(supaId, secret);

    const res = await request(app.getHttpServer())
      .post("/auth/onboarding")
      .set("Authorization", `Bearer ${token}`)
      .send({
        username: `${username}_changed`,
        displayName: "Changed Name",
        skillTier: "BEGINNER",
        avatarUrl: "https://example.com/other.png",
      })
      .expect(201);

    expect(res.body.username).toBe(username);
    expect(res.body.displayName).toBe("Lin Dan");
    expect(res.body.skillTier).toBe("PRO");
    expect(res.body.singlesRating).toBe(1700);
    expect(res.body.doublesRating).toBe(1700);
  });
});
