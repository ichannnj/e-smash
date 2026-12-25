import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { RoomsModule } from "../rooms/rooms.module";
import { StatsModule } from "../stats/stats.module";
import { MatchAlertsService } from "./match-alerts.service";
import { MatchFinalizationService } from "./match-finalization.service";
import { MatchUmpireService } from "./match-umpire.service";
import { MatchesConfirmQueue } from "./matches.confirm-queue";
import { MatchesController } from "./matches.controller";
import { MatchesService } from "./matches.service";

@Module({
  imports: [AuthModule, RoomsModule, StatsModule, NotificationsModule],
  controllers: [MatchesController],
  providers: [
    MatchesService,
    MatchUmpireService,
    MatchFinalizationService,
    MatchAlertsService,
    MatchesConfirmQueue,
  ],
  exports: [MatchesService],
})
export class MatchesModule {}
