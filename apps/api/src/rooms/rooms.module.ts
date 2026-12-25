import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { CourtCallQueue } from "./court-call.queue";
import { CourtCallService } from "./court-call.service";
import { RoomCourtService } from "./room-court.service";
import { RoomGuestsService } from "./room-guests.service";
import { RoomMembershipService } from "./room-membership.service";
import { RoomsController } from "./rooms.controller";
import { RoomsGateway } from "./rooms.gateway";
import { RoomsService } from "./rooms.service";

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [RoomsController],
  providers: [
    RoomsService,
    CourtCallQueue,
    CourtCallService,
    RoomCourtService,
    RoomMembershipService,
    RoomGuestsService,
    RoomsGateway,
  ],
  exports: [RoomsService, RoomsGateway],
})
export class RoomsModule {}
