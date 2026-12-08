# Research & Thesis Framing: Persistent "Group-Chat" Friendly Leagues, Leave/Rejoin, and Public vs. Private Rooms

**Date:** 2026-12-08  
**Scope:** Product thesis, competitive analysis, feasibility audit, and codebase gap analysis for turning ESmash's ephemeral `Room` model into a persistent friendly-league + public/private open-play platform.

---

## 1. The Thesis: What Problem Are We Actually Solving?

Recreational badminton players organize in two very different modes, yet almost every existing tool forces an awkward compromise:

1. **The "Group Chat" Crew (Private Friendly League):** A consistent friend group or club (8–30 regulars) plays every week. They coordinate in WhatsApp, Messenger, or Viber. They want casual drop-in flexibility—people arrive late, leave early, skip a week, and come back—_plus_ friendly bragging rights: cumulative standings, win rates, ELO progression, and Head-to-Head ("I beat you 6–2 this season").
2. **Open Play / Drop-In Nights (Public Rooms):** Venue hosts or organizers run multi-court sessions open to the public. Strangers and regulars of mixed skill levels show up, need fair court rotation without organizer burnout, and want live scoring/session leaderboards.

### Why Existing Tools Fail (Primary-Source Market Findings)

| Tool / Category                                                                                                                                                                           | What It Solves                                                       | Where It Breaks Down                                                                                                                                                                       |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **WhatsApp / Messenger / Viber GCs** ([jasonjara.dev](https://jasonjara.dev), [paqueueka.info](https://paqueueka.info))                                                                   | Zero-friction chat & weekly RSVP announcements                       | Linear chat cannot manage live queues ("put me next" gets buried), causes political/loudest-voice court hogging, and has **zero memory** for match scores, ELO, or rivalries.              |
| **Reclub** ([reclub.co](https://reclub.co))                                                                                                                                               | Club rosters, meet RSVPs, waitlists, chat boards, basic round-robins | Strong pre-session scheduling, but weak at live multi-court algorithmic matchmaking and real-time courtside umpire scoring (often paired with external queue tools).                       |
| **Playo** ([playo.co](https://playo.co))                                                                                                                                                  | Facility booking and public pickup-game discovery                    | Focused on court reservations and finding venues; not built for persistent friend-group micro-leagues or live court rotation/scoring.                                                      |
| **Dedicated Queue Apps** (e.g., _ShuttleFlow_, _Korte_, _SmashPlus_ — [shuttleflow.ph](https://shuttleflow.ph), [korteph.app](https://korteph.app), [smashplus.ph](https://smashplus.ph)) | On-site rotation, TV/mobile "Up Next" boards                         | Ephemeral session focus; once a session ends, friendly-league continuity, rivalry history, and cross-session progression are limited or absent.                                            |
| **Ladder / Club Rating Apps** (e.g., _Rallio_, _Rankat_, _RankedCourt_ — [rallio.io](https://rallio.io), [rankat.app](https://rankat.app), [rankedcourt.com](https://rankedcourt.com))    | Persistent Elo/ladder rankings and club codes                        | Designed around post-match score logging rather than solving live multi-court queue fairness (`Min-Heap` wait priority + bounded 2v2 skill balancing) and live rally-by-rally officiating. |

### ESmash's Core Thesis Contribution

> **ESmash bridges the gap between ephemeral live-queue apps and rigid tournament/ladder software by giving recreational badminton groups a "Group-Chat-Native Friendly League": live algorithmic court rotation + zero-friction drop-in/leave/comeback + persistent group-scoped stats and rivalries.**

Rather than forcing casual players into fixed-schedule brackets _or_ making every Tuesday night start from 0-0, ESmash separates **long-lived Social Identity (the Group / Friendly League)** from **short-lived Court Operations (the Session)**.

---

## 2. Codebase Reality Check (What Exists vs. What Is Missing)

Direct inspection of `apps/api/prisma/schema.prisma`, `apps/api/src/rooms/`, `apps/api/src/queue/`, `apps/api/src/stats/`, `apps/mobile/app/(tabs)/index.tsx`, and `apps/mobile/src/components/HostSessionModal.tsx` reveals:

### Already Implemented / Partially Modeled

- `RoomVisibility` (`PUBLIC`, `PRIVATE`) exists in `schema.prisma`, and `RoomsService.listRooms` filters `PUBLIC` rooms plus rooms where the user is a `RoomParticipant`.
- `ParticipantQueueStatus.LEFT` exists in `schema.prisma` and `packages/shared/src/contracts/api.ts`.
- `RoomParticipant` enforces `@@unique([roomId, userId])` and stores `gamesPlayed`, `sessionWins`, `sessionLosses`, and `effectiveRating`.
- `RoomParticipant` supports Walk-in Guests via `guestName` + `guestClaimCode` (allowing friends without accounts to play and claim stats later).
- `HeadToHead` (`playerAId < playerBId`, `matchType`), `User` Singles/Doubles ratings, and Redis `ZSET` keys (`leaderboard:session:{roomId}`, `leaderboard:weekly:{YYYY-Www}`) are implemented in `StatsService`.

### Critical Gaps Blocking the User's Vision

1. **No Persistent Group / League Entity:** A `Room` is a single session (`OPEN` -> `ENDED`). Starting a new session next week creates a brand-new `Room`, resetting `RoomParticipant` session stats and `leaderboard:session:{roomId}` to zero.
2. **Public vs. Private Is Incomplete & Unenforced:**
   - `HostSessionModal.tsx` has no visibility toggle (all mobile-created rooms default to `PUBLIC`).
   - `RoomsController.getRoomSnapshot` (`GET /rooms/:id`) and `RoomsGateway.handleJoinRoom` (`room:join`) have **no membership or privacy check**—anyone with a `roomId` can read or subscribe to a `PRIVATE` room.
   - Clicking a `PUBLIC` room on Home Hub navigates to `/room/${room.id}` without calling `POST /rooms/join`, leaving the viewer without a `RoomParticipant` row.
   - `RoomsService.joinRoom` rejects `room.status !== RoomStatus.OPEN` (blocking joins if a room is `ACTIVE`).
3. **No Leave / Rejoin Lifecycle:**
   - No `leave` endpoint or UI action exists; `ParticipantQueueStatus.LEFT` is never written.
   - `RoomsService.joinRoom` is a no-op when `existing` `RoomParticipant` exists, so a `LEFT` player could not rejoin `WAITING` (and `listRooms`/`getRoomSnapshot` do not filter `LEFT` status).
4. **Stats & Leaderboard Gaps:**
   - `StatsService.recordCompletedMatch` updates global ELO even if `room.isRanked === false`.
   - Redis `ZSET` leaderboards only count authenticated `wins` (skipping Walk-in Guests, Singles/Doubles separation, winrate, point differential, and group-scoped rankings).
   - `apps/mobile/app/(tabs)/leaderboards.tsx` currently renders `weeklyQuery` even when the `"Session Live"` tab is selected.

---

## 3. Feasibility Assessment

### Technical Feasibility: **High (Green)**

- The current architecture (NestJS + Prisma + PostgreSQL + Redis `ZSET` + Socket.IO Redis adapter) cleanly supports this without breaking ADR-0002 (NestJS/Prisma write boundary) or ADR-0003 (stateless pods + Redis fabric).
- **Persistent Group + Ephemeral Session** requires adding a `Club` / `League` (or `Crew`) model + `ClubMember` (with cumulative stats or materialized `ClubPlayerStats`), linking `Room.clubId` (nullable for standalone Public/Private rooms), and scoping `HeadToHead` or adding `ClubHeadToHead` / queryable match history.
- **Leave / Comeback inside a Session** is straightforward:
  - Leaving sets `queueStatus = LEFT` (if not currently `PLAYING`, or after their live match finishes), preserving `gamesPlayed`, `sessionWins`, `sessionLosses`, and `ClubMember` stats.
  - Rejoining transitions `LEFT -> WAITING` (updating `queuedSince` fairly so a player can't leave and rejoin to jump the queue, or applying a configurable fairness policy).
- **Privacy enforcement** simply requires membership/visibility guards on `GET /rooms/:id`, `RoomsGateway`, and `GET /clubs/:id`.

### Product & Adoption Feasibility: **High — With One Strategic Guardrail**

- **Do NOT build a full WhatsApp/Messenger clone.** Competing head-on with dedicated messaging apps causes high build cost and user resistance ("I already have 10 group chats").
- **Instead, act as the "League & Queue Engine" attached to their existing Group Chat:**
  - 1-tap shareable invite link / 6-char code for the Crew/Room.
  - Auto-generated **Post-Session Recap Card** (top winners, biggest ELO mover, notable H2H upsets, shuttle/court split summary) ready to paste back into WhatsApp/Messenger.
  - Lightweight _match/session event feed_ inside the group (e.g., "Session started at Eastside Hall", "Marco claimed #1 spot") rather than full free-form chat—unless chat is intentionally kept minimal.

---

## 4. Recommended Roadmap ("Thesis-Grade" Capabilities)

1. **Foundation (Immediate Target):**
   - **Public vs. Private Rooms:** Expose visibility in UI, enforce membership guards on private snapshots/WS rooms, fix 1-tap public room join, allow joining `ACTIVE` rooms.
   - **Leave & Comeback State Machine:** Explicit `POST /rooms/:id/leave` (`queueStatus = LEFT`, preserving stats) + clean rejoin (`LEFT -> WAITING` with fair `queuedSince`), handling edge cases when a player is `ON_DECK` or `PLAYING`.
   - **Persistent Friendly League (`Club` / `Crew`):** Private (invite-only) or Public group where members play recurring `Session`s (`Room`s), carrying forward cumulative wins, losses, games played, Group Rating/ELO, and Group Beat List (H2H) across weeks.
2. **High-Value Differentiators (Next Horizon):**
   - **Seasons / Friendly Cups:** Optional monthly/quarterly resets inside a Crew ("Season 3 Champion") while keeping All-Time history.
   - **Doubles Chemistry ("Best Partner" & "Nemesis"):** Track win rate _with_ each regular partner inside the group—huge social stickiness for doubles crews.
   - **Shuttle & Court Cost Splitter:** Per-session fee ledger divided by attendance or `gamesPlayed` (`plan.md` Phase 3) so organizers never chase payments manually in chat.
   - **Shareable Session Recap Cards:** Visual summary to drop straight into the group's existing chat app.

---

## Sources

- Competitive & workflow references: [Reclub](https://reclub.co), [Playo](https://playo.co), [Rallio](https://rallio.io), [Rankat](https://rankat.app), [RankedCourt](https://rankedcourt.com), [ShuttleFlow](https://shuttleflow.ph), [Korte](https://korteph.app), [SmashPlus](https://smashplus.ph), [SportEasy](https://sporteasy.net).
- Open-play group-chat & rotation problem writeups: [jasonjara.dev](https://jasonjara.dev), [paqueueka.info](https://paqueueka.info), [badmintonhouse.ca](https://badmintonhouse.ca).
- Codebase sources: `apps/api/prisma/schema.prisma`, `apps/api/src/rooms/rooms.service.ts`, `apps/api/src/queue/queue.service.ts`, `apps/api/src/stats/stats.service.ts`, `apps/api/src/matches/matches.service.ts`, `apps/mobile/app/(tabs)/index.tsx`, `apps/mobile/src/components/HostSessionModal.tsx`, `plan.md`, `GLOSSARY.md`.
