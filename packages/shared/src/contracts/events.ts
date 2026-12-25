import { z } from "zod";
import type { MatchFormat, MatchType } from "./api";

export const WS_EVENTS = {
  CLIENT: {
    ROOM_JOIN: "room:join",
    MATCH_JOIN: "match:join",
    MATCH_LEAVE: "match:leave",
    QUEUE_TOGGLE_STATUS: "queue:toggle_status",
    QM_OVERRIDE_UP_NEXT: "qm:override_up_next",
    MATCH_CLAIM_UMPIRE: "match:claim_umpire",
    MATCH_SCORE_POINT: "match:score_point",
    MATCH_UNDO_POINT: "match:undo_point",
  },
  SERVER: {
    ROOM_SNAPSHOT: "room:snapshot",
    COURT_CALL: "court:call",
    COURT_CALL_UPDATED: "court:call_updated",
    COURT_MATCH_STARTED: "court:match_started",
    MATCH_NEAR_END: "match:near_end",
    MATCH_FINISHED: "match:finished",
    MATCH_SCORE_UPDATED: "match:score_updated",
    MATCH_COMPLETED: "match:completed",
  },
} as const;

export const ScorePointPayloadSchema = z.object({
  matchId: z.string().uuid(),
  scoringTeam: z.union([z.literal(1), z.literal(2)]),
  expectedSequence: z.number().int().nonnegative(),
});

export type ScorePointPayload = z.infer<typeof ScorePointPayloadSchema>;

export const MatchJoinPayloadSchema = z.object({
  matchId: z.string().uuid(),
});

export const MatchLeavePayloadSchema = MatchJoinPayloadSchema;

export const CourtCallPlayerSchema = z.object({
  participantId: z.string(),
  userId: z.string().nullable(),
  team: z.number().int(),
  displayName: z.string(),
  lockedInAt: z.string().nullable(),
});

export const CourtCallEventSchema = z.object({
  matchId: z.string(),
  roomId: z.string(),
  courtId: z.string(),
  courtLabel: z.string(),
  callAttempt: z.number().int().nonnegative(),
  callDeadline: z.string(),
  matchType: z.string(),
  format: z.string(),
  players: z.array(CourtCallPlayerSchema),
});

export const CourtCallUpdatedSchema = z.object({
  matchId: z.string(),
  roomId: z.string(),
  courtId: z.string().nullable(),
  courtLabel: z.string().nullable(),
  callAttempt: z.number().int().nonnegative(),
  status: z.string(),
  expired: z.boolean().optional(),
  missingPlayerNames: z.array(z.string()).optional(),
  callDeadline: z.string().nullable().optional(),
  lockedInCount: z.number().int().nonnegative().optional(),
  eligibleCount: z.number().int().nonnegative().optional(),
});

export const MatchNearEndSchema = z.object({
  matchId: z.string(),
  roomId: z.string(),
  courtId: z.string().nullable(),
  courtLabel: z.string().nullable(),
  setNumber: z.number().int(),
  team1Score: z.number().int(),
  team2Score: z.number().int(),
  matchType: z.string(),
  format: z.string(),
});

export const MatchFinishedSchema = z.object({
  matchId: z.string(),
  roomId: z.string(),
  courtId: z.string().nullable(),
  courtLabel: z.string().nullable(),
  status: z.enum(["PENDING_CONFIRM", "COMPLETED"]),
  winningTeam: z.number().int().nullable(),
  setsJson: z.array(
    z.object({
      setNumber: z.number().int(),
      team1Score: z.number().int(),
      team2Score: z.number().int(),
      winner: z.number().int().nullable().optional(),
    }),
  ),
  currentSet: z.number().int(),
  playerUserIds: z.array(z.string()).optional(),
  ratingBefore: z.number().int().optional(),
  ratingAfter: z.number().int().nullable().optional(),
  ratingDelta: z.number().int().nullable().optional(),
});

export type CourtCallPlayer = z.infer<typeof CourtCallPlayerSchema>;
export type CourtCallEventPayload = z.infer<typeof CourtCallEventSchema>;
export type CourtCallUpdatedPayload = z.infer<typeof CourtCallUpdatedSchema>;
export type MatchNearEndPayload = z.infer<typeof MatchNearEndSchema>;
export type MatchFinishedPayload = z.infer<typeof MatchFinishedSchema>;
export type MatchScoreUpdatedPayload = {
  matchId: string;
  roomId: string;
  sequence: number;
  status: string;
};
export type CourtMatchStartedPayload = {
  matchId: string;
  roomId: string;
  courtId: string;
  courtLabel: string;
  matchType?: MatchType;
  format?: MatchFormat;
  playerUserIds?: string[];
};
export type MatchJoinPayload = z.infer<typeof MatchJoinPayloadSchema>;
