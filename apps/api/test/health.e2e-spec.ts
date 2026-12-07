import { Test } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import request from "supertest";
import { AppModule } from "../src/app.module";

describe("Health Probes (e2e)", () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /health/live returns 200 ok", async () => {
    const res = await request(app.getHttpServer()).get("/health/live").expect(200);
    expect(res.body.status).toBe("ok");
  });

  it("GET /health/ready returns 200 ready with live Postgres and Redis", async () => {
    const res = await request(app.getHttpServer()).get("/health/ready").expect(200);
    expect(res.body).toEqual({
      status: "ready",
      postgres: "up",
      redis: "up",
    });
  });
});
