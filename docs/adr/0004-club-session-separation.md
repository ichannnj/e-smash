# ADR-0004: Persistent Club & Ephemeral Room Separation

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Recreational badminton groups operate like persistent "group chats" (GCs) that play recurring weekly sessions, while public open-play nights operate as single-session drop-in lobbies. Previously, ESmash modeled only a single-session `Room` (`OPEN` → `ENDED`), causing all session stats and rivalries to reset to zero between weeks and leaving `PRIVATE` visibility and `LEFT` / rejoin flows unimplemented.

## Decision

1. **Two-Level Domain Model (`Club` vs. `Room`):**
   - Introduce `Club` (`PUBLIC` or `PRIVATE`, identified by a unique invite code) as the persistent friendly-league entity holding `ClubMember` records (`ACTIVE` / `LEFT`, `OWNER` / `ADMIN` / `MEMBER` roles, cumulative wins/losses/games, and independent `clubSinglesRating` / `clubDoublesRating`).
   - Keep `Room` as a single playing session (`OPEN` → `ACTIVE` → `ENDED`), optionally linked to a `Club` (`clubId`), while still supporting standalone `PUBLIC` / `PRIVATE` Rooms for one-off open play.
2. **Companion Engine Instead of Built-in Text Chat:**
   - Do not build a real-time group-chat messaging system in v1; instead provide a Club session feed and shareable post-session recap cards designed to drop back into existing WhatsApp/Messenger GCs.
3. **Scoped Ratings & Rivalries:**
   - Every match inside a `Club` `Room` updates `ClubMember` cumulative stats, Club ratings, and Club-scoped `HeadToHead` (`clubId != null`), and `QueueService` matchmakes inside `Club` `Room`s using Club ratings.
   - Global `User` ratings, Global Weekly Leaderboards, and Global `HeadToHead` (`clubId = null`) update **only** when `room.isRanked === true`.
4. **Non-Destructive Leave & Comeback:**
   - Mid-session `Room` leave marks `RoomParticipant.queueStatus = LEFT` while preserving `gamesPlayed`, `sessionWins`, and `sessionLosses` (cancelling any unlaunched `UP_NEXT` match if `ON_DECK`, blocking while `PLAYING`, and requiring an active `CO_QM` before `HOST_QM` can leave). Rejoining transitions `LEFT` → `WAITING` with a fresh `queuedSince` timestamp to prevent queue-jumping.
   - Leaving a `Club` soft-marks `ClubMember` as `LEFT` so rejoining restores all historical Club stats and rivalries.

## Considered Options

- **Long-lived / Reopenable `Room`:** Rejected because mixing single-night queue/court state (`UP_NEXT`, `LIVE`, `queuedSince`) with multi-month cumulative stats creates ambiguous session resets, clutters court history, and breaks `RoomLeaderboard` vs. all-time Club standings.
- **Built-in Real-Time Group Chat:** Rejected to avoid competing with WhatsApp/Messenger where friend groups already coordinate; ESmash focuses on live court rotation, officiating, and persistent stats.

## Consequences

- `PRIVATE` `Club`s and `PRIVATE` standalone `Room`s require strict membership/visibility enforcement on both REST (`GET /rooms/:id`, `GET /clubs/:id`) and Socket.IO (`room:join`).
- PostgreSQL `HeadToHead` uniqueness with nullable `clubId` must explicitly handle `NULL` equality (e.g., partial unique indexes for `clubId IS NULL` vs. `clubId IS NOT NULL`, or `NULLS NOT DISTINCT` on Postgres 15+).
- Walk-in Guests appear immediately on tonight's `Room` Session Leaderboard and backfill into `ClubMember` stats only after claiming their `guestClaimCode` into an authenticated `User` account.
