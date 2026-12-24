import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ClubActivityService } from "./club-activity.service";
import { ClubRecapService } from "./club-recap.service";
import { ClubStatsService } from "./club-stats.service";
import { ClubsController } from "./clubs.controller";
import { ClubsService } from "./clubs.service";

@Module({
  imports: [AuthModule],
  controllers: [ClubsController],
  providers: [ClubsService, ClubStatsService, ClubActivityService, ClubRecapService],
  exports: [ClubsService],
})
export class ClubsModule {}
