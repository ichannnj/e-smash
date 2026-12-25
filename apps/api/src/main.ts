import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "./app.module";
import { RedisIoAdapter } from "./redis/redis-io.adapter";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true, trustProxy: true }),
  );
  app.enableCors({
    origin: true,
    credentials: true,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
  });

  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connect().catch(() => undefined);
  app.useWebSocketAdapter(redisIoAdapter);
  app
    .getHttpAdapter()
    .getInstance()
    .addHook("onClose", async () => {
      await redisIoAdapter.onModuleDestroy();
    });
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, "0.0.0.0");
}

void bootstrap();
