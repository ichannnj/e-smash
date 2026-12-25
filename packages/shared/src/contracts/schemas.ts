import { z } from "zod";

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, "name is required"),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).optional(),
  isRanked: z.boolean().optional(),
  requireCourtCheckIn: z.boolean().optional(),
  courtCount: z.number().int().min(1).max(20).optional(),
  preferredType: z.enum(["SINGLES", "DOUBLES"]).optional(),
  defaultFormat: z.enum(["SINGLE_SET_21", "SINGLE_SET_30", "BWF_BEST_OF_3"]).optional(),
  clubId: z.string().min(1).nullable().optional(),
});

export const joinRoomSchema = z.object({
  joinCode: z.string().trim().min(1, "joinCode is required"),
});

export const updateRoomSchema = z.object({
  name: z.string().trim().min(1, "name cannot be empty").optional(),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).optional(),
  isRanked: z.boolean().optional(),
  requireCourtCheckIn: z.boolean().optional(),
  preferredType: z.enum(["SINGLES", "DOUBLES"]).optional(),
  defaultFormat: z.enum(["SINGLE_SET_21", "SINGLE_SET_30", "BWF_BEST_OF_3"]).optional(),
});

export const addCourtSchema = z.object({
  label: z.string().trim().min(1, "label cannot be empty").optional(),
});

export const matchIdBodySchema = z.object({
  matchId: z.string().trim().min(1, "matchId is required"),
});

export const delegateRoleSchema = z.object({
  role: z.enum(["HOST_QM", "CO_QM", "PLAYER"]),
});

export const addGuestSchema = z.object({
  guestName: z.string().trim().min(1, "guestName is required"),
  skillTier: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "PRO"]).optional(),
});

export const createClubSchema = z.object({
  name: z.string().trim().min(1, "name is required"),
  description: z.string().optional(),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).optional(),
});

export const joinClubSchema = z.object({
  inviteCode: z.string().trim().min(1, "inviteCode is required"),
});

export const updateClubMemberRoleSchema = z.object({
  role: z.enum(["OWNER", "ADMIN", "MEMBER"]),
});

export const claimGuestSchema = z.object({
  guestClaimCode: z.string().trim().min(1, "guestClaimCode is required"),
});

export const onboardUserSchema = z.object({
  username: z.string().trim().min(1, "username is required"),
  displayName: z.string().trim().min(1, "displayName is required"),
  skillTier: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "PRO"]),
  avatarUrl: z.string().nullable().optional(),
});

export const updateProfileSchema = z.object({
  username: z.string().trim().min(1, "username cannot be empty").optional(),
  displayName: z.string().trim().min(1, "displayName cannot be empty").optional(),
  skillTier: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "PRO"]).optional(),
  avatarUrl: z.string().nullable().optional(),
});

export const benchToggleSchema = z.object({
  status: z.enum(["WAITING", "BENCHED"]),
});

export const generateUpNextSchema = z.object({
  matchType: z.enum(["SINGLES", "DOUBLES"]).optional(),
});

export const manualUpNextSchema = z.object({
  matchType: z.enum(["SINGLES", "DOUBLES"]),
  team1ParticipantIds: z.array(z.string().trim().min(1)).min(1),
  team2ParticipantIds: z.array(z.string().trim().min(1)).min(1),
});

export const overrideUpNextSchema = z
  .object({
    team1UserIds: z.array(z.string().trim().min(1)).optional(),
    team2UserIds: z.array(z.string().trim().min(1)).optional(),
    team1ParticipantIds: z.array(z.string().trim().min(1)).optional(),
    team2ParticipantIds: z.array(z.string().trim().min(1)).optional(),
    matchType: z.enum(["SINGLES", "DOUBLES"]).optional(),
  })
  .refine(
    (d) =>
      ((d.team1UserIds?.length ?? 0) > 0 && (d.team2UserIds?.length ?? 0) > 0) ||
      ((d.team1ParticipantIds?.length ?? 0) > 0 && (d.team2ParticipantIds?.length ?? 0) > 0),
    { message: "Both teams must include at least one player ID" },
  );

export const scorePointSchema = z.object({
  scoringTeam: z.union([z.literal(1), z.literal(2)]),
  expectedSequence: z.number().int().nonnegative(),
});

export const undoPointSchema = z.object({
  expectedSequence: z.number().int().nonnegative(),
});

export const releaseUmpireSchema = z.object({
  lockToken: z.string().trim().min(1).optional(),
});

export const lockInPlayerSchema = z.object({
  participantId: z.string().trim().min(1, "participantId is required"),
  lockedIn: z.boolean(),
});
