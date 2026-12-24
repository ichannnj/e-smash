import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ClubStatsService } from "./club-stats.service";
import { ClubsController } from "./clubs.controller";
import { ClubsService } from "./clubs.service";

@Module({
  imports: [AuthModule],
  controllers: [ClubsController],
  providers: [ClubsService, ClubStatsService],
  exports: [ClubsService],
})
export class ClubsModule {}
