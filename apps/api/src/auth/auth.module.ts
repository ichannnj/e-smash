import { Module } from "@nestjs/common";
import { GuestsModule } from "../guests/guests.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { SupabaseJwtGuard } from "./supabase-jwt.guard";
import { SupabaseTokenVerifier } from "./supabase-token.verifier";

@Module({
  imports: [GuestsModule],
  controllers: [AuthController],
  providers: [AuthService, SupabaseJwtGuard, SupabaseTokenVerifier],
  exports: [SupabaseJwtGuard, SupabaseTokenVerifier],
})
export class AuthModule {}
