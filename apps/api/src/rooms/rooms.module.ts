import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RoomCourtService } from "./room-court.service";
import { RoomGuestsService } from "./room-guests.service";
import { RoomMembershipService } from "./room-membership.service";
import { RoomsController } from "./rooms.controller";
import { RoomsGateway } from "./rooms.gateway";
import { RoomsService } from "./rooms.service";

@Module({
  imports: [AuthModule],
  controllers: [RoomsController],
  providers: [
    RoomsService,
    RoomCourtService,
    RoomMembershipService,
    RoomGuestsService,
    RoomsGateway,
  ],
  exports: [RoomsService, RoomsGateway],
})
export class RoomsModule {}
