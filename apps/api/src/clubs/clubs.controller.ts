import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { CurrentAuthUser } from "../auth/current-user.decorator";
import { SupabaseJwtGuard, type AuthUser } from "../auth/supabase-jwt.guard";
import { ClubStatsService } from "./club-stats.service";
import {
  ClubsService,
  type CreateClubInput,
  type JoinClubInput,
  type UpdateClubMemberRoleInput,
} from "./clubs.service";

@Controller("clubs")
@UseGuards(SupabaseJwtGuard)
export class ClubsController {
  constructor(
    private readonly clubsService: ClubsService,
    private readonly clubStatsService: ClubStatsService,
  ) {}

  @Get()
  listClubs(@CurrentAuthUser() user: AuthUser) {
    return this.clubsService.listClubs(user.supabaseAuthId);
  }

  @Post()
  createClub(@CurrentAuthUser() user: AuthUser, @Body() body: CreateClubInput) {
    return this.clubsService.createClub(user.supabaseAuthId, body);
  }

  @Post("join")
  joinClub(@CurrentAuthUser() user: AuthUser, @Body() body: JoinClubInput) {
    return this.clubsService.joinClubByInviteCode(user.supabaseAuthId, body);
  }

  @Get(":id")
  getClubDetail(@Param("id") clubId: string, @CurrentAuthUser() user: AuthUser) {
    return this.clubsService.getClubDetail(clubId, user.supabaseAuthId);
  }

  @Get(":id/leaderboard")
  getClubLeaderboard(@Param("id") clubId: string, @CurrentAuthUser() user: AuthUser) {
    return this.clubStatsService.getLeaderboard(clubId, user.supabaseAuthId);
  }

  @Get(":id/head-to-head")
  getClubHeadToHead(@Param("id") clubId: string, @CurrentAuthUser() user: AuthUser) {
    return this.clubStatsService.getHeadToHead(clubId, user.supabaseAuthId);
  }

  @Post(":id/leave")
  leaveClub(@Param("id") clubId: string, @CurrentAuthUser() user: AuthUser) {
    return this.clubsService.leaveClub(clubId, user.supabaseAuthId);
  }

  @Patch(":id/members/:memberId/role")
  updateMemberRole(
    @Param("id") clubId: string,
    @Param("memberId") memberId: string,
    @CurrentAuthUser() user: AuthUser,
    @Body() body: UpdateClubMemberRoleInput,
  ) {
    return this.clubsService.updateMemberRole(clubId, memberId, user.supabaseAuthId, body);
  }
}
