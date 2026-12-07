import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { AuthService, DevTokenDto, OnboardUserDto } from "./auth.service";
import { CurrentAuthUser } from "./current-user.decorator";
import { AuthUser, SupabaseJwtGuard } from "./supabase-jwt.guard";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("dev-token")
  issueDevToken(@Body() dto: DevTokenDto) {
    return this.authService.issueDevToken(dto);
  }

  @UseGuards(SupabaseJwtGuard)
  @Get("me")
  getMe(@CurrentAuthUser() authUser: AuthUser) {
    return this.authService.getMe(authUser.supabaseAuthId);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post("onboarding")
  onboard(@CurrentAuthUser() authUser: AuthUser, @Body() dto: OnboardUserDto) {
    return this.authService.onboardUser(authUser.supabaseAuthId, dto);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post("claim-guest")
  claimGuest(@CurrentAuthUser() authUser: AuthUser, @Body() body: { guestClaimCode: string }) {
    return this.authService.claimGuest(authUser.supabaseAuthId, body.guestClaimCode);
  }
}
