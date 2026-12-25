import { Body, Controller, Delete, Get, Patch, Post, UseGuards } from "@nestjs/common";
import {
  UpdateProfileInput,
  claimGuestSchema,
  onboardUserSchema,
  updateProfileSchema,
  type RegisterPushTokenInput,
  type UnregisterPushTokenInput,
} from "@esmash/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { PushTokensService } from "../notifications/push-tokens.service";
import { RateLimit, RedisRateLimitGuard } from "../redis/rate-limit.guard";
import { AccountDeletionService } from "./account-deletion.service";
import { AuthService, DevTokenDto, OnboardUserDto } from "./auth.service";
import { CurrentAuthUser } from "./current-user.decorator";
import { AuthUser, SupabaseJwtGuard } from "./supabase-jwt.guard";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly accountDeletionService: AccountDeletionService,
    private readonly pushTokens: PushTokensService,
  ) {}

  @Post("dev-token")
  issueDevToken(@Body() dto: DevTokenDto) {
    return this.authService.issueDevToken(dto);
  }

  @UseGuards(SupabaseJwtGuard)
  @Get("me")
  getMe(@CurrentAuthUser() authUser: AuthUser) {
    return this.authService.getMe(authUser.supabaseAuthId, authUser.email);
  }

  @UseGuards(SupabaseJwtGuard)
  @Patch("me")
  updateMe(
    @CurrentAuthUser() authUser: AuthUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: UpdateProfileInput,
  ) {
    return this.authService.updateProfile(authUser.supabaseAuthId, dto, authUser.email);
  }

  @UseGuards(SupabaseJwtGuard)
  @Delete("me")
  deleteMe(@CurrentAuthUser() authUser: AuthUser) {
    return this.accountDeletionService.deleteAccount(authUser.supabaseAuthId, authUser.iat);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post("onboarding")
  onboard(
    @CurrentAuthUser() authUser: AuthUser,
    @Body(new ZodValidationPipe(onboardUserSchema)) dto: OnboardUserDto,
  ) {
    return this.authService.onboardUser(authUser.supabaseAuthId, dto);
  }

  @UseGuards(SupabaseJwtGuard, RedisRateLimitGuard)
  @RateLimit({ keyPrefix: "auth:claim-guest", limit: 5, windowSeconds: 60 })
  @Post("claim-guest")
  claimGuest(
    @CurrentAuthUser() authUser: AuthUser,
    @Body(new ZodValidationPipe(claimGuestSchema)) body: { guestClaimCode: string },
  ) {
    return this.authService.claimGuest(authUser.supabaseAuthId, body.guestClaimCode);
  }

  @UseGuards(SupabaseJwtGuard)
  @Post("push-tokens")
  registerPushToken(
    @CurrentAuthUser() authUser: AuthUser,
    @Body() body: Partial<RegisterPushTokenInput>,
  ) {
    return this.pushTokens.register(authUser.supabaseAuthId, body);
  }

  @UseGuards(SupabaseJwtGuard)
  @Delete("push-tokens")
  unregisterPushToken(
    @CurrentAuthUser() authUser: AuthUser,
    @Body() body: Partial<UnregisterPushTokenInput>,
  ) {
    return this.pushTokens.unregister(authUser.supabaseAuthId, body);
  }
}
