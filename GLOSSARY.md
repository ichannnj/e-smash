# ESmash Domain Glossary

Canonical ubiquitous language for ESmash. Use these exact terms in code, schemas, tests, ADRs, and GitHub issues.

---

## Core Entities & Roles

- **User**: The ESmash player record (`username`, `displayName`, `skillTier`, `avatarUrl`, ratings, and match/club history) mutated strictly through the application API.
- **Auth Identity**: The external authentication credential and session record (email, password, OAuth links, and refresh tokens) owned by the identity provider; email addresses remain solely in Auth Identity and are not duplicated on `User`.
- **Club**: A persistent friendly league or recurring playing group (`PUBLIC` or `PRIVATE`) identified by a unique invite code, hosting recurring **Room** sessions and accumulating cross-session member stats, ratings, and rivalries. _Avoid_: Group Chat, GC, Crew, League (as entity name).
- **ClubMember**: A `User`'s persistent membership in a **Club** (`ACTIVE` or `LEFT`), carrying cumulative **Club** stats (`clubWins`, `clubLosses`, `clubGamesPlayed`, `clubSinglesRating`, `clubDoublesRating`) and `ClubRole` (`OWNER`, `ADMIN`, `MEMBER`) across all sessions in that **Club**.
- **Room**: A single badminton session space (standalone or hosted inside a **Club**; `PUBLIC` or `PRIVATE`, ranked or casual) identified by a unique 6-character join code (e.g., `SMASH7`) and containing courts, participants, and matches. _Avoid_: Session (as entity name).
- **Court**: A physical playing court inside a `Room` (`label`, `sortOrder`), holding at most one `currentMatchId` at any time.
- **Queuemaster (QM)**: The session organizer (`HOST_QM`) or delegated co-organizer (`CO_QM`) with authority to configure courts, override `UP_NEXT` matches, launch matches onto courts, and unlock/override umpires.
- **RoomParticipant**: A player enrolled in a `Room` (either an authenticated `User` or a **Walk-in Guest** with `guestName` and `guestClaimCode`), carrying session stats (`gamesPlayed`, `sessionWins`, `sessionLosses`, `queuedSince`) and `queueStatus`.
- **Walk-in Guest**: A `RoomParticipant` without a `User` account (`userId = null`) whose stats can be claimed later via `guestClaimCode`. Matches involving a **Walk-in Guest** count toward the **Session Leaderboard** and **Club** standings/ratings (with Club-only backfill on claim), and are excluded from global **User** ratings and the **Weekly Leaderboard**.

---

## Matchmaking & Queueing

- **SkillTier**: Onboarding skill bracket (`BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `PRO`) seeding initial `singlesRating` / `doublesRating` and `effectiveRating`.
- **QueueStatus**: Participant availability state: `WAITING` (eligible for matchmaking), `ON_DECK` (assigned to an `UP_NEXT` match), `PLAYING` (active in a `LIVE` match), `PAUSED` (sitting out), `LEFT` (departed room).
- **Wait Priority**: Fairness ordering of `WAITING` participants by longest `waitSeconds = now - queuedSince`, tie-broken by fewest `gamesPlayed` in the session, using a Min-Heap.
- **Bounded 2v2 Optimizer**: Combinatorial search over the top-$k$ (`k = 8`) waiting players ($\binom{8}{4} \cdot 3 = 210$ splits) minimizing team rating gap, internal team spread, and repeat-partner/opponent penalties.
- **QM Override**: Manual modification by `HOST_QM` or `CO_QM` to an `UP_NEXT` match (swapping players or switching Singles/Doubles), setting `isQmOverridden = true`.

---

## Live Scoring & Confirmation

- **MatchStatus**: Lifecycle state machine: `UP_NEXT` → `COURT_CALL` → `LIVE` → `PENDING_CONFIRM` → `COMPLETED` (or `CANCELLED`).
- **Umpire**: An active (`queueStatus !== LEFT`) room participant—a non-playing bystander, an active **QM**, or a playing participant in casual rooms (or ranked rooms with no non-playing human present)—holding the exclusive **Umpire Lock** (`lock:umpire:{matchId}` + `Match.umpireUserId`) to record or undo points on a `LIVE` match.
- **Umpire Lock**: Distributed Redis mutex (`SET NX PX` + Lua fencing token) preventing split-brain score mutations across NestJS pods.
- **Court Call**: A timed readiness window (`COURT_CALL`, default 60s) initiated by a **Queuemaster (QM)** when assigning an `UP_NEXT` match to an idle **Court** on a room with `requireCourtCheckIn`. Assigned human players receive an interactive alert, **Walk-in Guests** auto-confirm, and a versioned BullMQ timer notifies the QM on expiry.
- **Check In** (UI `"Lock In · I'm at Court"`): A player's confirmation during a **Court Call**. When every eligible human player has Checked In, the match atomically auto-starts from `COURT_CALL` to `LIVE`.
- **Near-End Reminder**: A deduplicated, non-blocking heads-up sent to `ON_DECK` players of the first `UP_NEXT` match (and room QMs) when a `LIVE` court enters the clinching set within 3 points of winning or reaches Match Point, latched once per clinching set via `nearEndAlertedSet`.
- **ScoreEvent**: Append-only scoring or undo event carrying a monotonic per-match `sequence` number, enabling deterministic cross-set Undo and idempotent offline-reconnect replay (`expectedSequence`).
- **Confirmation Window**: The 60-second `PENDING_CONFIRM` period scheduled via BullMQ after an umpire submits a winning score, finalized early by an authorized confirmer (in ranked rooms, a losing-team player or active non-playing **QM**—never single-handedly by a winner) or auto-completed when the timer expires; losing-team players may dispute/undo the winning point during this window.

---

## Ratings, Leaderboards & Rivalry

- **Glicko-2 / ELO Hybrid**: Dual rating system tracking `singlesRating`/`singlesRd` and `doublesRating`/`doublesRd` independently, with K-factor decay and capped margin-of-victory dampener.
- **Session Leaderboard**: Live per-**Room** standings including **Walk-in Guests**.
- **Club Leaderboard**: Cumulative cross-session standings for a **Club** across all its **Room** sessions (`ACTIVE` and `LEFT` **ClubMembers**).
- **Weekly Leaderboard**: Global ISO-week standings across `isRanked = true` rooms for Singles and Doubles (requiring a minimum ranked match threshold).
- **HeadToHead (Beat List)**: Materialized rivalry record keyed by canonical lexicographical pair (`playerAId < playerBId`), `matchType`, and optional **Club** scope (global for ranked rooms, plus per-**Club** for Club sessions), updated atomically inside the `COMPLETED` transaction for `O(1)` `"I defeated this guy"` lookups.
- **Share Card**: A visual bragging-rights graphic generated from a **User**'s **Weekly Leaderboard**, **Session Leaderboard**, or **Club Leaderboard** rank, Match victory, **HeadToHead (Beat List)** rivalry, or **Club** post-session recap for social sharing. _Avoid_: Flex Card, Brag Card, Screenshot Card.
- **Story Sticker**: A transparent-background variant of a **Share Card** intended to be layered over a player's own court photo or video in Instagram or Facebook Stories. _Avoid_: Overlay PNG, Transparent Watermark.
