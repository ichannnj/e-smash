import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { SupabaseJwtGuard } from "./supabase-jwt.guard";

@Module({
  controllers: [AuthController],
  providers: [AuthService, SupabaseJwtGuard],
  exports: [SupabaseJwtGuard],
})
export class AuthModule {}
