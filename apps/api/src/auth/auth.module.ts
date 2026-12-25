import { Module } from "@nestjs/common";
import { GuestsModule } from "../guests/guests.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { AccountDeletionService } from "./account-deletion.service";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { SupabaseAdminService } from "./supabase-admin.service";
import { SupabaseJwtGuard } from "./supabase-jwt.guard";
import { SupabaseTokenVerifier } from "./supabase-token.verifier";

@Module({
  imports: [GuestsModule, NotificationsModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    AccountDeletionService,
    SupabaseAdminService,
    SupabaseJwtGuard,
    SupabaseTokenVerifier,
  ],
  exports: [SupabaseJwtGuard, SupabaseTokenVerifier],
})
export class AuthModule {}
