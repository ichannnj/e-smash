import { Test, TestingModule } from "@nestjs/testing";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { createHmac } from "crypto";
import { io, type Socket } from "socket.io-client";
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

interface JoinResult {
  joined?: string;
  error?: string;
}

interface JoinAck {
  joined?: string;
  status?: string;
  message?: string;
}

function joinRoom(socket: Socket, roomId: string): Promise<JoinResult> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ error: "timed out" }), 3000);
    const finish = (result: JoinResult) => {
      clearTimeout(timer);
      socket.off("exception", onException);
      resolve(result);
    };
    const onException = (exception: { message?: string } | string) => {
      finish({ error: typeof exception === "string" ? exception : exception.message });
    };
    socket.once("exception", onException);
    socket.emit("room:join", { roomId }, (response: JoinAck) => {
      if (response?.status === "error") {
        finish({ error: response.message ?? "Socket error" });
      } else {
        finish({ joined: response?.joined });
      }
    });
  });
}

function connectSocket(url: string, token?: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(url, {
      transports: ["websocket"],
      reconnection: false,
      auth: token ? { token } : undefined,
    });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

describe("RoomsGateway private-room auth (e2e)", () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let baseUrl: string;
  let roomId: string;
  const secret = process.env.SUPABASE_JWT_SECRET as string;
  const stamp = Date.now();
  const ownerAuthId = `e2e-gw-owner-${stamp}`;
  const outsiderAuthId = `e2e-gw-outsider-${stamp}`;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.listen(0, "127.0.0.1");
    baseUrl = await app.getUrl();
    prisma = app.get(PrismaService);

    const owner = await prisma.user.create({
      data: {
        supabaseAuthId: ownerAuthId,
        username: `gw_owner_${stamp}`,
        displayName: "Gateway Owner",
      },
    });
    await prisma.user.create({
      data: {
        supabaseAuthId: outsiderAuthId,
        username: `gw_outsider_${stamp}`,
        displayName: "Gateway Outsider",
      },
    });
    const room = await prisma.room.create({
      data: {
        code: `G${String(stamp).slice(-5)}`,
        name: "Gateway Private Room",
        visibility: "PRIVATE",
        hostUserId: owner.id,
      },
    });
    roomId = room.id;
    await prisma.roomParticipant.create({
      data: { roomId, userId: owner.id, role: "HOST_QM" },
    });
  });

  afterAll(async () => {
    await prisma.room.deleteMany({ where: { id: roomId } });
    await prisma.user.deleteMany({
      where: { supabaseAuthId: { in: [ownerAuthId, outsiderAuthId] } },
    });
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }
    await app.close();
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }
  });

  async function open(token?: string): Promise<Socket> {
    const socket = await connectSocket(baseUrl, token);
    sockets.push(socket);
    return socket;
  }

  it("allows the room owner with a valid token to join", async () => {
    const socket = await open(signTestJwt(ownerAuthId, secret));
    await expect(joinRoom(socket, roomId)).resolves.toEqual({ joined: `room:${roomId}` });
  });

  it("rejects a valid non-participant token", async () => {
    const socket = await open(signTestJwt(outsiderAuthId, secret));
    await expect(joinRoom(socket, roomId)).resolves.toEqual({
      error: "Private room access denied",
    });
  });

  it("rejects a missing or tampered token", async () => {
    const missing = await open();
    await expect(joinRoom(missing, roomId)).resolves.toEqual({
      error: "Missing authentication token",
    });

    const token = signTestJwt(ownerAuthId, secret);
    const tampered = await open(`${token}x`);
    await expect(joinRoom(tampered, roomId)).resolves.toEqual({
      error: "Invalid authentication token",
    });
  });
});
