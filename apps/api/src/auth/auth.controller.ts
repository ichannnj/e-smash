import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { AuthService, OnboardUserDto } from "./auth.service";
import { CurrentAuthUser } from "./current-user.decorator";
import { AuthUser, SupabaseJwtGuard } from "./supabase-jwt.guard";

@Controller("auth")
@UseGuards(SupabaseJwtGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get("me")
  getMe(@CurrentAuthUser() authUser: AuthUser) {
    return this.authService.getMe(authUser.supabaseAuthId);
  }

  @Post("onboarding")
  onboard(@CurrentAuthUser() authUser: AuthUser, @Body() dto: OnboardUserDto) {
    return this.authService.onboardUser(authUser.supabaseAuthId, dto);
  }

  @Post("claim-guest")
  claimGuest(@CurrentAuthUser() authUser: AuthUser, @Body() body: { guestClaimCode: string }) {
    return this.authService.claimGuest(authUser.supabaseAuthId, body.guestClaimCode);
  }
}
