# ADR-0007: Ranked Integrity & Walk-in Guest Isolation

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

In ranked rooms (`isRanked = true`), hosts can create **Walk-in Guests** seeded at arbitrary **SkillTiers** (e.g., `PRO` = 1700 Elo) and previously could score and confirm matches themselves. Without isolation, any player could host a ranked room, add fake `PRO` guests, score 21–0 wins, and farm Global Elo and **Weekly Leaderboard** standings. Meanwhile, friendly **Club** sessions genuinely rely on Walk-in Guests for drop-in friends who claim their history later (ADR-0004), and 4-player ranked rooms often have no non-playing bystander to umpire.

## Decision

1. **Walk-in Guest Isolation from Global Ranked Tracks:** Any match containing one or more **Walk-in Guests** (`userId === null`) is automatically excluded from Global **User** Elo updates, Global **HeadToHead** (`clubId = null`), and the Global **Weekly Leaderboard**, even inside an `isRanked = true` room. Those matches still count toward tonight's **Session Leaderboard** and persistent **Club** standings/ratings (`ClubMember` + Club-scoped `HeadToHead`). Claiming a `guestClaimCode` later backfills **Club** stats/ratings only—never retroactive Global Elo or Weekly Leaderboard credit.
2. **Active-Participant Match Authority & Anti-Self-Confirmation:** All match read/write endpoints require active (`queueStatus !== LEFT`) room membership (or public room visibility for read). Only the active **Umpire Lock** holder (`umpireUserId`) or an active **QM** may record or undo points. Playing participants may claim the **Umpire Lock** in casual rooms, or in ranked rooms only when they are an active playing **QM** or when zero non-playing human participants exist in the room. In ranked matches, a winning-team player cannot single-handedly finalize `PENDING_CONFIRM`; early confirmation requires an active losing-team player or an active non-playing **QM** (otherwise the 60s **Confirmation Window** auto-finalizes), and losing-team players may dispute/undo the winning point while `PENDING_CONFIRM`.

## Considered Options

- **Ban Walk-in Guests from `isRanked = true` rooms completely:** Rejected because social clubs often run ranked rooms while still welcoming an occasional walk-in friend on a side court.
- **Cap Guest initial `SkillTier` at `BEGINNER`:** Rejected because a fake `BEGINNER` guest still farms Weekly Leaderboard win counts and lower-tier Elo, while degrading matchmaking balance for genuinely strong walk-ins.
- **Require strict non-playing umpire in all ranked rooms:** Rejected because 4-player rooms (1 court, 4 friends) have no bystander and would be unable to score at all.

## Consequences

- Global Elo and Weekly Leaderboards reflect verified human-vs-human matches only, eliminating guest-farming exploits without breaking friendly Club sessions.
- `GuestClaimService` and `StatsService` must skip global rating/H2H/weekly-leaderboard writes whenever any `MatchPlayer` in the match was a Walk-in Guest at match time.
- Mobile UI should surface a clear inline badge when a match in a ranked room includes a Walk-in Guest ("Session & Club only — unranked globally") and show a Dispute/Undo control to losing-team players during `PENDING_CONFIRM`.
