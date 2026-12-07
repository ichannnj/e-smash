import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { RoomsModule } from "../rooms/rooms.module";
import { QueueController } from "./queue.controller";
import { QueueService } from "./queue.service";

@Module({
  imports: [PrismaModule, RoomsModule],
  controllers: [QueueController],
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
