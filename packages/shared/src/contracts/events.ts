import { z } from "zod";

export const WS_EVENTS = {
  CLIENT: {
    ROOM_JOIN: "room:join",
    QUEUE_TOGGLE_STATUS: "queue:toggle_status",
    QM_OVERRIDE_UP_NEXT: "qm:override_up_next",
    MATCH_CLAIM_UMPIRE: "match:claim_umpire",
    MATCH_SCORE_POINT: "match:score_point",
    MATCH_UNDO_POINT: "match:undo_point",
  },
  SERVER: {
    ROOM_SNAPSHOT: "room:snapshot",
    COURT_MATCH_STARTED: "court:match_started",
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
