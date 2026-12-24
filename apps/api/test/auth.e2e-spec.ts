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
  const secret = process.env.SUPABASE_JWT_SECRET ?? "dev-jwt-secret";
  const supaId = `e2e-supa-${Date.now()}`;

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
    await prisma.user.deleteMany({ where: { supabaseAuthId: supaId } });
    await app.close();
  });

  it("GET /auth/me returns 401 without Bearer token", async () => {
    await request(app.getHttpServer()).get("/auth/me").expect(401);
  });

  it("POST /auth/onboarding seeds SkillTier rating and GET /auth/me returns user", async () => {
    const token = signTestJwt(supaId, secret);

    const onboardRes = await request(app.getHttpServer())
      .post("/auth/onboarding")
      .set("Authorization", `Bearer ${token}`)
      .send({
        username: `smash_${Date.now()}`,
        displayName: "Lin Dan",
        skillTier: "PRO",
      })
      .expect(201);

    expect(onboardRes.body.doublesRating).toBe(1700);
    expect(onboardRes.body.skillTier).toBe("PRO");

    const meRes = await request(app.getHttpServer())
      .get("/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(meRes.body.supabaseAuthId).toBe(supaId);
  });
});
