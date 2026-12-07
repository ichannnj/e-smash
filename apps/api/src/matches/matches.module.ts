import { Module } from "@nestjs/common";
import { RoomsModule } from "../rooms/rooms.module";
import { MatchesConfirmQueue } from "./matches.confirm-queue";
import { MatchesController } from "./matches.controller";
import { MatchesService } from "./matches.service";

@Module({
  imports: [RoomsModule],
  controllers: [MatchesController],
  providers: [MatchesService, MatchesConfirmQueue],
  exports: [MatchesService],
})
export class MatchesModule {}
