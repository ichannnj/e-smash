# ESmash Domain Glossary

Canonical ubiquitous language for ESmash. Use these exact terms in code, schemas, tests, ADRs, and GitHub issues.

---

## Core Entities & Roles

- **Room**: A badminton session space (public or private, ranked or casual) identified by a unique 6-character join code (e.g., `SMASH7`) and containing courts, participants, and matches.
- **Court**: A physical playing court inside a `Room` (`label`, `sortOrder`), holding at most one `currentMatchId` at any time.
- **Queuemaster (QM)**: The session organizer (`HOST_QM`) or delegated co-organizer (`CO_QM`) with authority to configure courts, override `UP_NEXT` matches, launch matches onto courts, and unlock/override umpires.
- **RoomParticipant**: A player enrolled in a `Room` (either an authenticated `User` or a **Walk-in Guest** with `guestName` and `guestClaimCode`), carrying session stats (`gamesPlayed`, `sessionWins`, `sessionLosses`, `queuedSince`) and `queueStatus`.
- **Walk-in Guest**: A `RoomParticipant` without a `User` account (`userId = null`) whose stats can be claimed later via `guestClaimCode`.

---

## Matchmaking & Queueing

- **SkillTier**: Onboarding skill bracket (`BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `PRO`) seeding initial `singlesRating` / `doublesRating` and `effectiveRating`.
- **QueueStatus**: Participant availability state: `WAITING` (eligible for matchmaking), `ON_DECK` (assigned to an `UP_NEXT` match), `PLAYING` (active in a `LIVE` match), `PAUSED` (sitting out), `LEFT` (departed room).
- **Wait Priority**: Fairness ordering of `WAITING` participants by longest `waitSeconds = now - queuedSince`, tie-broken by fewest `gamesPlayed` in the session, using a Min-Heap.
- **Bounded 2v2 Optimizer**: Combinatorial search over the top-$k$ (`k = 8`) waiting players ($\binom{8}{4} \cdot 3 = 210$ splits) minimizing team rating gap, internal team spread, and repeat-partner/opponent penalties.
- **QM Override**: Manual modification by `HOST_QM` or `CO_QM` to an `UP_NEXT` match (swapping players or switching Singles/Doubles), setting `isQmOverridden = true`.

---

## Live Scoring & Confirmation

- **MatchStatus**: Lifecycle state machine: `UP_NEXT` → `LIVE` → `PENDING_CONFIRM` → `COMPLETED` (or `CANCELLED`).
- **Umpire**: A room participant (not playing in that match, or a QM) holding the exclusive **Umpire Lock** (`lock:umpire:{matchId}` + `Match.umpireUserId`) to record or undo points on a `LIVE` match.
- **Umpire Lock**: Distributed Redis mutex (`SET NX PX` + Lua fencing token) preventing split-brain score mutations across NestJS pods.
- **ScoreEvent**: Append-only scoring or undo event carrying a monotonic per-match `sequence` number, enabling deterministic cross-set Undo and idempotent offline-reconnect replay (`expectedSequence`).
- **Confirmation Window**: The 60-second `PENDING_CONFIRM` period scheduled via BullMQ after an umpire submits a winning score, finalized early by team/QM confirmation or auto-completed when the timer expires.

---

## Ratings, Leaderboards & Rivalry

- **Glicko-2 / ELO Hybrid**: Dual rating system tracking `singlesRating`/`singlesRd` and `doublesRating`/`doublesRd` independently, with K-factor decay and capped margin-of-victory dampener.
- **Session Leaderboard**: Live per-room standings stored in Redis `ZSET`, including Walk-in Guests.
- **Weekly Leaderboard**: Global ISO-week standings across `isRanked = true` rooms for Singles and Doubles (requiring a minimum ranked match threshold).
- **HeadToHead (Beat List)**: Materialized rivalry record keyed by canonical lexicographical pair (`playerAId < playerBId`) and `matchType`, updated atomically inside the `COMPLETED` transaction for `O(1)` `"I defeated this guy"` lookups.
