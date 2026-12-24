import { Module } from "@nestjs/common";
import { GuestClaimService } from "./guest-claim.service";

@Module({
  providers: [GuestClaimService],
  exports: [GuestClaimService],
})
export class GuestsModule {}
