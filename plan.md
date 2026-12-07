# ESmash — Badminton Queueing, Live Scoring & Rivalry Platform Plan

## Goal Description

**ESmash** is a **horizontally scalable**, cross-platform mobile and web application for badminton communities, casual sessions, and clubs. Beyond solving court-side chaos (multi-court skill-based **Singles & Doubles matchmaking**, **live Umpire scoring**, **Session/Weekly/All-Time Leaderboards**, and **Head-to-Head "I defeated this guy" Rivalries**), this project is engineered as a **hands-on distributed systems & DSA showcase**—demonstrating load balancing, stateless horizontal scaling, caching strategies, concurrency control, and optimal data structures in production.

### Core Tech Stack

- **Frontend (Universal Cross-Platform):** **React Native (Expo SDK + Expo Router)** targeting iOS, Android, and **Expo Web** (so walk-in players without the app installed can scan a QR code and view/join or claim stats on mobile web).
- **Backend API & Realtime Engine:** **NestJS (TypeScript) on Fastify (`@nestjs/platform-fastify`)** with **Socket.IO + `@socket.io/redis-adapter`** so WebSocket rooms scale horizontally across $N$ stateless API instances.
- **Load Balancing & Edge:** **NGINX / Envoy (L7 Load Balancer)** with TLS termination, WebSocket upgrade support, sticky-session handshake routing, and `/health/live` + `/health/ready` probes.
- **Database & ORM:** **Supabase PostgreSQL** (Primary + Read Replica + PgBouncer Transaction Pooler) accessed via **Prisma ORM** (with `DIRECT_URL` for migrations and indexed SQL/materialized paths for heavy analytics).
- **Auth & Storage:** **Supabase Auth** (Google, Apple, Email Magic Link/Password) verified via stateless JWT Guard in NestJS + **Supabase Storage** for avatars and generated Victory Cards.
- **Caching, Queues & Distributed Locks:** **Redis** for WebSocket Pub/Sub, **BullMQ** background job queues, **Sorted Sets (`ZSET`)** for real-time leaderboards, Sliding-Window rate limiting, and atomic Lua/Redlock court & umpire locks.

### Key Architectural Principles

1. **Stateless API Pods + Centralized Shared State:** Zero game or socket state lives exclusively in Node.js memory. Every NestJS pod is disposable and horizontally scalable behind a load balancer; Redis + PostgreSQL hold the source of truth.
2. **Supabase Auth + NestJS + Prisma Boundary:** Mobile clients never write directly to Postgres via PostgREST. **All mutations** flow through NestJS so matchmaking, ELO math, umpire locks, and WebSocket broadcasts stay strictly atomic and tamper-proof.
3. **Engineering & DSA-First Design:** Every core feature maps cleanly to a foundational Data Structure or Distributed Systems pattern (Min-Heaps, Skip Lists/`ZSET`, Event Stacks, Distributed Mutexes, Read/Write Splitting, Cache-Aside) with explicit Big-O targets.

---

## System Architecture (Horizontally Scalable)

```mermaid
flowchart TB
    subgraph Clients["Clients (Expo Universal)"]
        IOS["iOS App"]
        AND["Android App"]
        WEB["Expo Web (QR Walk-ins)"]
    end

    LB["L7 Load Balancer (NGINX / Cloud ALB)\nSticky WS Handshake + TLS + Rate Limit"]

    subgraph Compute["Stateless NestJS + Fastify Cluster (Auto-Scaled N Pods)"]
        API1["Pod 1: REST + Socket.IO"]
        API2["Pod 2: REST + Socket.IO"]
        APIN["Pod N: REST + Socket.IO"]
        WORKER["BullMQ Worker Pods\n(60s Confirm Timers, Push, Cards)"]
    end

    subgraph RedisLayer["Redis Cluster (In-Memory Fabric)"]
        PUBSUB["Socket.IO Redis Pub/Sub Adapter"]
        LOCKS["Atomic Locks (Redlock / Lua SET NX)"]
        ZSET["ZSET Leaderboards + Hot Room Cache"]
        QUEUE["BullMQ Job Queues + Rate Limiter"]
    end

    subgraph DataLayer["Supabase Managed Services"]
        AUTH["Supabase Auth (Stateless JWT)"]
        STOR["Supabase Storage (Avatars / Cards)"]
        POOL["PgBouncer Connection Pooler"]
        PG_PRI[("Postgres Primary\n(Transactional Writes)")]
        PG_REP[("Postgres Read Replica\n(Weekly/Global Stats)")]
    end

    IOS & AND & WEB -->|Login| AUTH
    IOS & AND & WEB -->|HTTPS + WSS| LB
    LB --> API1 & API2 & APIN
    API1 & API2 & APIN <-->|Pub/Sub, Locks, Cache| RedisLayer
    WORKER <-->|Consume Jobs| QUEUE
    API1 & API2 & APIN & WORKER -->|Writes| POOL --> PG_PRI
    PG_PRI -->|Async Replication| PG_REP
    API1 & API2 & APIN -->|Heavy Reads| PG_REP
    API1 & API2 & APIN -->|Signed Upload URLs| STOR
```

---

## Monorepo Structure (`pnpm` + `Turborepo`)

```text
ESmash/
├── .agents/
│   ├── skills.json                 # Registers categorized skill folders for Antigravity
│   └── skills/                     # Organized skill packs (mattpocock, expo, nestjs, prisma, devops, project-esmash)
├── .github/
│   ├── CODEOWNERS
│   ├── dependabot.yml
│   ├── PULL_REQUEST_TEMPLATE.md
│   ├── ISSUE_TEMPLATE/             # Feature Spec, Implementation Ticket, Bug Report, Infra/Chore
│   └── workflows/                  # ci.yml, cd-api.yml, cd-mobile-web.yml, release.yml, issue-triage.yml
├── .husky/                         # pre-commit (lint-staged), commit-msg (commitlint), pre-push (branch guard + checks)
├── docs/
│   ├── agents/                     # issue-tracker.md, triage-labels.md, domain.md
│   └── adr/                        # Architecture Decision Records (0001..N)
├── apps/
│   ├── mobile/                     # React Native (Expo + Expo Router + NativeWind)
│   │   ├── app/
│   │   │   ├── (auth)/             # Login, Onboarding, Initial Skill Tier Picker
│   │   │   ├── (tabs)/             # Home (Nearby/Join), Stats & Rivalry, Leaderboards, Profile
│   │   │   ├── room/[id]/          # Live Room Lobby, Courts, Up-Next Queue, Session Board
│   │   │   ├── match/[id]/         # Live Umpire Scoreboard & Spectator View
│   │   │   └── player/[id].tsx     # Player Profile + H2H "Beat List" Comparison
│   │   └── src/
│   │       ├── stores/             # Zustand (live room/match state) + TanStack Query (REST)
│   │       └── sockets/            # Typed Socket.IO client & offline action buffer
│   └── api/                        # NestJS + Fastify Backend (Stateless Pod)
│       ├── prisma/
│       │   └── schema.prisma
│       └── src/
│           ├── auth/               # Supabase JWT verification guard + Guest claim flow
│           ├── rooms/              # Room creation, QR/Code join, Co-QM delegation, Courts
│           ├── queue/              # Min-Heap + Combinatorial Matchmaker, ELO/Glicko, QM Overrides
│           ├── matches/            # Live scoring state machine, Redlock Umpire lock, BullMQ confirm
│           ├── stats/              # Redis ZSET Leaderboards, Weekly Read-Replica queries, H2H
│           ├── realtime/           # Socket.IO Gateway + @socket.io/redis-adapter
│           └── common/             # Redis locks, Token-Bucket Rate Limiter, Health & OTel metrics
├── packages/
│   └── shared/                     # Shared TypeScript DTOs, Zod schemas, WS event contracts, BWF rules
├── infra/
│   ├── docker-compose.yml          # Local dev Postgres 16 + Redis 7
│   ├── nginx/nginx.conf            # L7 Load Balancer (WS upgrade, sticky ip_hash, upstream health)
│   ├── docker-compose.scale.yml    # Local multi-pod cluster (NGINX + 3x NestJS + Redis + Postgres)
│   └── k6/load-test.js             # Concurrent WebSocket & Matchmaking load test suite
├── scripts/                        # Utility scripts (e.g., link-flat-skills.sh)
├── AGENTS.md                       # Step-by-step agent & engineering workflow constitution
├── GLOSSARY.md                     # Canonical domain vocabulary
├── CONTRIBUTING.md                 # Local setup, branching, and commit standards
└── plan.md
```

---

## Core Domain Model & Prisma Schema (`apps/api/prisma/schema.prisma`)

```prisma
enum SkillTier {
  BEGINNER
  INTERMEDIATE
  ADVANCED
  PRO
}

enum RoomVisibility {
  PUBLIC
  PRIVATE
}

enum RoomStatus {
  OPEN
  ACTIVE
  ENDED
}

enum ParticipantRole {
  HOST_QM
  CO_QM
  PLAYER
}

enum ParticipantQueueStatus {
  WAITING
  ON_DECK
  PLAYING
  PAUSED
  LEFT
}

enum MatchFormat {
  SINGLE_SET_21
  SINGLE_SET_30
  BWF_BEST_OF_3
}

enum MatchType {
  SINGLES
  DOUBLES
}

enum MatchStatus {
  UP_NEXT         // Editable by Queuemaster before court launch
  LIVE            // Active on a court with live scoring
  PENDING_CONFIRM // Umpire submitted final score; brief confirmation window
  COMPLETED       // Finalized; ratings, stats & H2H updated
  CANCELLED
}

model User {
  id             String    @id @default(uuid())
  supabaseAuthId String    @unique
  username       String    @unique
  displayName    String
  avatarUrl      String?
  skillTier      SkillTier @default(BEGINNER)
  singlesRating  Int       @default(1200)
  doublesRating  Int       @default(1200)
  singlesRd      Float     @default(350) // Rating Deviation (Glicko-2 confidence)
  doublesRd      Float     @default(350)
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt

  participants   RoomParticipant[]
  matchPlayers   MatchPlayer[]
  umpiredMatches Match[]           @relation("MatchUmpire")
}

model Room {
  id              String         @id @default(uuid())
  code            String         @unique // 6-char join code (e.g., "SMASH7")
  name            String
  venueName       String?
  latitude        Float?
  longitude       Float?
  visibility      RoomVisibility @default(PUBLIC)
  isRanked        Boolean        @default(true) // Ranked rooms feed Global Weekly Leaderboards
  defaultFormat   MatchFormat    @default(SINGLE_SET_21)
  preferredType   MatchType      @default(DOUBLES)
  allowMixedModes Boolean        @default(true) // Allow QM to mix Singles & Doubles courts
  status          RoomStatus     @default(OPEN)
  hostUserId      String
  createdAt       DateTime       @default(now())
  endedAt         DateTime?

  courts          Court[]
  participants    RoomParticipant[]
  matches         Match[]
}

model Court {
  id             String  @id @default(uuid())
  roomId         String
  label          String  // e.g., "Court 1", "Court A"
  sortOrder      Int
  currentMatchId String? @unique

  room           Room    @relation(fields: [roomId], references: [id], onDelete: Cascade)
  currentMatch   Match?  @relation("ActiveCourtMatch", fields: [currentMatchId], references: [id])
}

model RoomParticipant {
  id              String                 @id @default(uuid())
  roomId          String
  userId          String?                // Null if walk-in Guest
  guestName       String?                // Used when userId is null
  guestClaimCode  String?                @unique // QR/code so walk-in can claim stats later
  guestTier       SkillTier?             // Seed rating if walk-in guest
  effectiveRating Int                    @default(1200)
  role            ParticipantRole        @default(PLAYER)
  queueStatus     ParticipantQueueStatus @default(WAITING)
  gamesPlayed     Int                    @default(0)
  sessionWins     Int                    @default(0)
  sessionLosses   Int                    @default(0)
  queuedSince     DateTime               @default(now())
  joinedAt        DateTime               @default(now())

  room            Room                   @relation(fields: [roomId], references: [id], onDelete: Cascade)
  user            User?                  @relation(fields: [userId], references: [id])
  matchEntries    MatchPlayer[]

  @@unique([roomId, userId])
  @@index([roomId, queueStatus, queuedSince])
}

model Match {
  id              String      @id @default(uuid())
  roomId          String
  courtId         String?
  matchType       MatchType
  format          MatchFormat
  status          MatchStatus @default(UP_NEXT)
  isQmOverridden  Boolean     @default(false)
  umpireUserId    String?
  umpireLockedAt  DateTime?
  winningTeam     Int?        // 1 or 2
  setsJson        Json        @default("[]") // [{ setNumber: 1, team1: 21, team2: 18 }]
  currentSet      Int         @default(1)
  confirmDeadline DateTime?
  startedAt       DateTime?
  completedAt     DateTime?
  createdAt       DateTime    @default(now())

  room            Room        @relation(fields: [roomId], references: [id], onDelete: Cascade)
  activeOnCourt   Court?      @relation("ActiveCourtMatch")
  umpire          User?       @relation("MatchUmpire", fields: [umpireUserId], references: [id])
  players         MatchPlayer[]
  scoreEvents     ScoreEvent[]

  @@index([roomId, status])
  @@index([completedAt])
}

model MatchPlayer {
  id              String          @id @default(uuid())
  matchId         String
  participantId   String
  userId          String?         // Denormalized for fast global/H2H indexing
  team            Int             // 1 or 2
  ratingBefore    Int
  ratingAfter     Int?
  ratingDelta     Int?
  confirmedResult Boolean         @default(false)

  match           Match           @relation(fields: [matchId], references: [id], onDelete: Cascade)
  participant     RoomParticipant @relation(fields: [participantId], references: [id])
  user            User?           @relation(fields: [userId], references: [id])

  @@unique([matchId, participantId])
  @@index([userId, matchId])
}

model ScoreEvent {
  id          String   @id @default(uuid())
  matchId     String
  sequence    Int      // Monotonic sequence per match (enables Undo & offline sync)
  setNumber   Int
  scoringTeam Int      // 1 or 2
  team1Score  Int
  team2Score  Int
  isUndo      Boolean  @default(false)
  actorUserId String
  createdAt   DateTime @default(now())

  match       Match    @relation(fields: [matchId], references: [id], onDelete: Cascade)

  @@unique([matchId, sequence])
}

// Materialized / Upserted H2H table for instant "I defeated this guy" lookups
model HeadToHead {
  id           String    @id @default(uuid())
  playerAId    String    // Always lexicographically smaller userId
  playerBId    String    // Always lexicographically larger userId
  matchType    MatchType
  playerAWins  Int       @default(0)
  playerBWins  Int       @default(0)
  lastMatchId  String?
  lastPlayedAt DateTime?

  @@unique([playerAId, playerBId, matchType])
  @@index([playerAId])
  @@index([playerBId])
}
```

---

## Automatic Matchmaking & Skill Rating Algorithm (`apps/api/src/queue`)

### 1. Initial Skill Seeding & Dynamic Rating (Glicko-2 / ELO Hybrid)

- **Seed Rating by Onboarding Tier:**
  - `BEGINNER`: `1000`
  - `INTERMEDIATE`: `1250`
  - `ADVANCED`: `1550`
  - `PRO`: `1850`
- **Separate Ratings:** `singlesRating` and `doublesRating` are tracked independently.
- **Doubles Team Rating & Update:**
  - Team rating: $R_{T1} = \frac{R_{P1} + R_{P2}}{2}$, $R_{T2} = \frac{R_{P3} + R_{P4}}{2}$.
  - Expected win probability: $E_1 = \frac{1}{1 + 10^{(R_{T2} - R_{T1}) / 400}}$.
  - K-factor scales from `40` (first 10 games, high uncertainty) down to `24` (established players).
  - Margin-of-victory dampener (up to `1.2x` for dominant wins, capped to prevent farming).

### 2. Wait-Time-Weighted Fairness Queue (Doubles & Singles)

When a court opens or the Queuemaster triggers **Auto-Generate Up Next**:

1. **Candidate Pool:** All `RoomParticipant`s with `queueStatus = WAITING`, excluding anyone already in an `UP_NEXT` or `LIVE` match.
2. **Wait Priority Score:** Sort candidates by `waitSeconds = now - queuedSince` (tie-broken by fewest `gamesPlayed` in the session). Select the top $N$ eligible players (e.g., top 8 waiting players for Doubles, top 4 for Singles) so nobody sits on the bench endlessly.
3. **Optimal Combination Search:** Evaluate all valid 2v2 partitions (for top 8 waiting players: $\binom{8}{4} \times 3 = 210$ combinations — `<1ms` in Node.js) minimizing:
   $$\text{Cost}(A, B) = w_1 | \bar{R}_A - \bar{R}_B | + w_2 \cdot \text{MaxInternalSkillGap} + w_3 \cdot \text{RepeatPartnerPenalty} + w_4 \cdot \text{RepeatOpponentPenalty} - w_5 \cdot \sum \text{WaitTime}$$
   - `RepeatPartnerPenalty`: Penalizes pairing two players who teamed up in the previous 2 matches.
   - `RepeatOpponentPenalty`: Encourages fresh matchups across the session.
4. **Editable "Up Next" Buffer + Queuemaster Override:**
   - Generated matches land in `status = UP_NEXT` (visible to all room participants as "On Deck").
   - Any `HOST_QM` or `CO_QM` can **swap any player**, **drag players between Team 1 / Team 2**, **switch Singles ↔ Doubles**, or **replace with a specific waiting player**. Doing so flags `isQmOverridden = true` and updates `queueStatus` (`ON_DECK` / `WAITING`) atomically.
   - Tapping **"Start on Court X"** locks the court via Redis mutex, sets `status = LIVE`, and broadcasts `court:match_started` to the room.

---

## Live Scoring, Umpire Control & Confirmation State Machine (`apps/api/src/matches`)

```mermaid
stateDiagram-v2
    [*] --> UP_NEXT: Auto-queued or QM created
    UP_NEXT --> LIVE: QM assigns to free Court
    LIVE --> LIVE: Umpire claims / scores / undoes point
    LIVE --> PENDING_CONFIRM: Winning condition met & Umpire submits
    PENDING_CONFIRM --> LIVE: Umpire or QM rejects / corrects score
    PENDING_CONFIRM --> COMPLETED: Player/QM confirms OR 60s timer expires
    COMPLETED --> [*]: Ratings, Stats & H2H updated atomically
```

### Umpire Locking & Anti-Abuse Rules

- **Claiming Umpire:** Any player in the room (not currently playing in that match, or a QM) can tap **"Be Umpire"** on a `LIVE` court. Backed by a Redis lock + `Match.umpireUserId` check — only **one** active umpire holds score controls at a time.
- **Force Unlock / Handoff:** The active umpire can tap **"Hand Off Umpire"**, or any `HOST_QM` / `CO_QM` can tap **"Override / Unlock Umpire"** if the umpire's phone dies or they step away.
- **BWF Scoring Rules Engine (`packages/shared/src/bwf.ts`):**
  - Supports `SINGLE_SET_21` (win at 21, win by 2, cap at 30), `SINGLE_SET_30`, and `BWF_BEST_OF_3` (first to 2 sets).
  - Every tap emits `match:score_point` with a client-side `expectedSequence` so duplicate taps or brief WiFi drops don't double-count points.
  - **Undo Last Point:** Pops/compensates the latest `ScoreEvent` cleanly, even across set boundaries.
- **Result Confirmation:**
  - When the match reaches winning score, the Umpire taps **"Finish Match"**.
  - Match transitions to `PENDING_CONFIRM` for **60 seconds**: participating players & QMs see a toast/modal to **"Confirm"** (any 1 player from each team OR any QM finalizes immediately) or **"Dispute / Edit"**. If uncontested after 60s, a scheduled NestJS job auto-finalizes to `COMPLETED`.

---

## Real-Time WebSocket Protocol (`apps/api/src/realtime`)

All room clients subscribe to `room:{roomId}`, and spectators/umpire on a court also subscribe to `match:{matchId}`:

| Direction       | Event Name            | Payload Summary                                                     |
| :-------------- | :-------------------- | :------------------------------------------------------------------ |
| Client → Server | `room:join`           | `{ roomId }` (authenticates membership, returns full room snapshot) |
| Client → Server | `queue:toggle_status` | `{ roomId, status: 'WAITING' \| 'PAUSED' }`                         |
| Client → Server | `qm:override_up_next` | `{ roomId, matchId, team1ParticipantIds, team2ParticipantIds }`     |
| Client → Server | `match:claim_umpire`  | `{ matchId }`                                                       |
| Client → Server | `match:score_point`   | `{ matchId, scoringTeam: 1 \| 2, expectedSequence }`                |
| Client → Server | `match:undo_point`    | `{ matchId, expectedSequence }`                                     |
| Server → Client | `room:snapshot`       | Full courts, live matches, up-next queue, waiting list              |
| Server → Client | `match:score_updated` | `{ matchId, setsJson, currentSet, sequence, umpireUserId }`         |
| Server → Client | `match:completed`     | `{ matchId, winningTeam, ratingDeltas, h2hUpdates }`                |

---

## Leaderboards, Weekly Stats & "I Defeated This Guy" Rivalry System (`apps/api/src/stats`)

### Leaderboard Scopes

1. **Session Leaderboard (Live inside every Room):**
   - Ranked by `Session Wins`, `Winrate %`, `Point Differential (+ / -)`, `Current Win Streak`, and `Games Played`. Includes Walk-in Guests.
2. **Weekly Leaderboard (Global All-Sessions & Room-Series Scoped):**
   - Aggregates `COMPLETED` matches from `isRanked = true` rooms within the current ISO week.
   - Separate tabs for **Singles** & **Doubles** with a minimum games threshold (e.g., `>= 3` ranked matches to appear on Global Weekly Top 100).
   - Tracks: **Wins, Losses, Winrate %, Avg Points Scored per Game (Singles & Doubles), Points Conceded, Current ELO Rating, Weekly ELO Gain (`+42`)**.
3. **All-Time Global & Club Leaderboards:**
   - Top ELO ratings, Most Wins, Longest Win Streaks.

### "I Defeated This Guy" Rivalry & Trophy Features

- **Instant H2H Updating:** Inside the same DB transaction as `COMPLETED`, NestJS upserts `HeadToHead` for every opposing pair (`1` pair in Singles, `4` pairs in Doubles).
- **Rivalry Profile (`player/[id]`):**
  - Displays your exact record vs. that player (e.g. **"You vs. Marco: 4W - 1L (Singles) | 6W - 3L (Doubles)"**) plus active streak badges against them.
  - **"Beat List" / Trophy Wall:** Filterable list on your profile showing everyone you've defeated, sorted by most victories, highest-rated upset defeated, or most recent win.
  - **Shareable Victory Card (Phase 2):** Auto-generated graphic card ("I DEFEATED @marco 21-17 • +18 ELO") shareable to social/messaging apps.

---

## Horizontal Scalability, Load Balancing & Distributed Systems

ESmash is explicitly structured so any layer can scale horizontally without rewriting application code:

### 1. L7 Load Balancing & WebSocket Sticky Routing (`infra/nginx/nginx.conf`)

- **HTTP & WebSocket Upgrade:** NGINX (or Cloud ALB / Cloudflare) terminates TLS and routes `/api/*` and `/socket.io/*` across $N$ NestJS pods (`api-1`, `api-2`, ..., `api-N`) with `Upgrade` and `Connection: upgrade` headers.
- **Sticky Sessions for Handshake (`ip_hash` / Cookie Affinity):** Socket.IO starts with HTTP long-polling before upgrading to WebSocket. Sticky routing ensures the handshake completes on the same pod, while **after upgrade**, any pod can broadcast to any client via Redis Pub/Sub.
- **Zero-Downtime Rolling Deploys & Health Probes:**
  - `GET /health/live` — confirms Fastify event loop is responsive.
  - `GET /health/ready` — verifies Postgres + Redis connectivity before the load balancer sends traffic; supports graceful `SIGTERM` WebSocket draining.

### 2. Stateless Multi-Pod Concurrency & Distributed Locking

- **Cross-Pod Realtime Sync:** `@socket.io/redis-adapter` guarantees that when Player A (connected to `Pod 1`) taps a point, Player B (connected to `Pod 3`) receives `match:score_updated` within `<50ms`.
- **Atomic Redis Locks (`SET key owner NX PX ttl`) + Lua CAS:**
  - Launching a match onto a court (`lock:court:{courtId}`) and claiming Umpire (`lock:umpire:{matchId}`) acquire distributed Redis locks with **fencing tokens** / ownership checks via atomic Lua scripts (`DEL` only if token matches) so split-brain race conditions are impossible across pods.

### 3. Database Scaling, Connection Pooling & Read/Write Splitting

- **PgBouncer Pooling:** Prevents connection exhaustion when auto-scaling to 10+ NestJS pods.
- **Primary vs. Read Replica Routing:** Transactional mutations (matchmaking, score writes, `COMPLETED` ELO + `HeadToHead` commits) hit the **Primary**, while heavy analytical queries (Global Weekly Top 100, All-Time Stats, `"Beat List"` scans) can route to a **Read Replica**.
- **Pre-Aggregated Materialization:** `HeadToHead` is upserted atomically at match completion (`O(1)` lookup by composite unique index) rather than scanning millions of historical `MatchPlayer` rows on every profile view.

### 4. Caching, Backpressure & Async Job Offloading (`BullMQ`)

- **Cache-Aside + Write-Through:** Active room snapshots and Global Weekly Leaderboards are cached in Redis with targeted invalidation on `match:completed`, cutting Postgres read load by `>90%`.
- **BullMQ Background Workers:** Offloads non-blocking work off the request/WS hot path:
  - Delayed 60-second `PENDING_CONFIRM` auto-finalization jobs (survives pod restarts, unlike `setTimeout`).
  - Push notifications (`On Deck` / `Court Ready`) and Shareable Victory Card image rendering.
- **Sliding-Window Rate Limiter:** Redis-backed per-user/IP rate limiter protecting `score_point` taps, room creation, and matchmaking triggers from spam or accidental tap floods.

### 5. Observability & Performance Budgets

- **Metrics & Tracing:** Prometheus `/metrics` (p95/p99 HTTP & WebSocket broadcast latency, Redis cache hit ratio, Node.js event-loop lag, DB query duration) + OpenTelemetry trace propagation across pods and BullMQ workers.

---

## Data Structures, Algorithms & Optimization (DSA Blueprint)

Every core product problem in ESmash is implemented using a deliberate, complexity-bounded data structure or algorithm:

| ESmash Feature                          | Data Structure / Algorithm                                                                                          | Time / Space Complexity                                   | Engineering Rationale                                                                                                               |
| :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------- |
| **Queue Priority Selection**            | **Min-Heap / Priority Queue** (keyed by `queuedSince`, tie-broken by `gamesPlayed`)                                 | `O(N log N)` build / `O(k log N)` extract top-$k$         | Prevents player starvation; guarantees longest-waiting players enter the matchmaking candidate window first.                        |
| **Doubles 2v2 Team Pairing**            | **Bounded Combinatorial Search + Cost Minimization** over top-$k$ ($k=8 \implies \binom{8}{4}\cdot 3 = 210$ splits) | `O(1)` bounded (`<= 210` ops, `<1ms`)                     | Evaluates exact global optimum across skill balance, internal team gap, and fairness without exponential blowup on 50-player rooms. |
| **Repeat Partner / Opponent Avoidance** | **Weighted Co-Occurrence Adjacency Map** (`Map<PairKey, DecayWeight>`)                                              | `O(1)` lookup per pair                                    | Tracks recent teammates/opponents in a sliding match window so players rotate partners naturally.                                   |
| **Live Session & Weekly Leaderboards**  | **Redis `ZSET` (Skip List + Hash Table)**                                                                           | `O(log N)` score update, `O(log N + M)` Top-M range query | Supports instant rank lookups (`ZREVRANK`) and Top-100 pagination without `ORDER BY` table scans on every tab switch.               |
| **Live Scoring & Multi-Set Undo**       | **Event-Sourced Command Stack** (`ScoreEvent` monotonic `sequence` log)                                             | `O(1)` append / `O(1)` undo                               | Guarantees deterministic state transitions, safe undo across set boundaries, and idempotent offline-reconnect replay.               |
| **Head-to-Head `"Beat List"`**          | **Canonical Lexicographical Pair Hashing** (`min(A,B), max(A,B)`) + B-Tree Unique Index                             | `O(1)` indexed upsert & lookup                            | Avoids duplicate `(A,B)` vs `(B,A)` rows and replaces `O(M)` match history scans with a single indexed row read.                    |
| **Spam & Tap Flood Protection**         | **Redis Sliding-Window / Token Bucket** (Lua script)                                                                | `O(1)` atomic check & increment                           | Prevents accidental double-taps or abusive bursts from hitting Postgres across any pod.                                             |
| **Court & Umpire Concurrency**          | **Distributed Mutex (`SET NX PX`) + Monotonic Fencing Token**                                                       | `O(1)` Redis round-trip                                   | Guarantees mutual exclusion when two players tap "Claim Umpire" on different API pods within the same millisecond.                  |

---

## Engineering Workflow, Branching & CI/CD Architecture

ESmash follows a disciplined, production-grade software delivery lifecycle across four long-lived environment branches:

### 1. Four-Tier Branching & Promotion Topology

- **`dev` (Active Integration):** All feature, fix, chore, and docs branches (`feat/*`, `fix/*`, `chore/*`, `docs/*`) branch off `dev` and **squash-merge** back into `dev`.
- **`staging` (QA & Integration):** Promoted from `dev` via Promotion PR (merge commit).
- **`pre-production` (Release Candidate & Load Testing):** Promoted from `staging` via Promotion PR (merge commit).
- **`main` (Production):** Default GitHub branch, promoted from `pre-production` via Promotion PR (merge commit) with automated SemVer tagging and `CHANGELOG.md` updates via **Release Please**.
- **`hotfix/*`:** Branched from `main` for urgent production fixes, merged to `main`, and sequentially back-merged down (`main` → `pre-production` → `staging` → `dev`).

### 2. GitHub Actions CI/CD & Quality Gates

- **PR CI (`ci.yml`):** Enforces the Branch Promotion Matrix + Conventional Commit PR titles (`branch-guard`), runs Prisma validation/generation, Turborepo `lint`, `typecheck`, `test`, `build`, Expo Web export verification, ephemeral Postgres 16 + Redis 7 E2E tests, Gitleaks secret scanning, and `pnpm audit --prod`.
- **Multi-Environment CD (`cd-api.yml`, `cd-mobile-web.yml`):** Builds and pushes multi-stage API Docker images to GHCR (`ghcr.io/ichannnj/e-smash-api:<env>`), exports Expo Web artifacts, and triggers secret-gated Prisma migrations, deploy webhooks, and Expo EAS Updates per environment channel (`development`, `staging`, `pre-production`, `production`).
- **GitHub Issues & Agentic Engineering (`AGENTS.md`, `GLOSSARY.md`, `.agents/skills/`):** Uses `mattpocock/skills` + curated stack skills (`expo`, `nestjs`, `prisma`, `supabase`, `turborepo`, `docker`, `redis`) organized by category under `.agents/skills/` and registered via `.agents/skills.json`, paired with structured Issue Forms, canonical triage labels, and `docs/adr/` records.

---

## Phased Delivery Roadmap

### Phase 0 — Repository, Environment, CI/CD & Agentic Foundation

- Four-tier Git branching (`dev`, `staging`, `pre-production`, `main`), Husky/lint-staged/commitlint/pre-push hooks, and `AGENTS.md` + `GLOSSARY.md` + `docs/adr/`.
- Organized `.agents/skills/` hierarchy + `.agents/skills.json` + GitHub Issue Forms, triage labels, Milestones, and seeded Phase 1 backlog.
- GitHub Actions CI/CD (`ci.yml`, `cd-api.yml`, `cd-mobile-web.yml`, `release.yml`, `issue-triage.yml`), Dependabot, and `CODEOWNERS`.
- Runnable `pnpm` + Turborepo monorepo skeleton (`packages/shared`, `apps/api` with NestJS/Fastify/Prisma/Redis `/health/live` & `/health/ready`, `apps/mobile` with Expo Router + NativeWind, `infra/docker-compose.yml`).

### Phase 1 — Core MVP (Playable Courtside + Horizontally Scalable Foundation)

- Monorepo setup (`pnpm`, Turborepo, Expo, NestJS + Fastify, Prisma, Supabase Postgres + Auth, Redis).
- User Auth + Onboarding Skill Tier + Guest Walk-in slot & Claim QR flow.
- Room creation (Public/Private, Ranked/Casual toggle, multi-court setup, 6-char code + QR join, Co-QM delegation).
- Smart Matchmaking Engine (Min-Heap + bounded 2v2 optimizer + co-occurrence penalty + ELO/Glicko) + QM "Up Next" overrides.
- Live Scoreboard + Redlock Single-Umpire claim/lock + `sequence`-based Undo + BullMQ 60s Confirm flow.
- Session Leaderboard (`ZSET`), Weekly & All-Time Leaderboards (Singles/Doubles stats, avg points, winrate), and H2H "Beat List" Rivalry lookups.

### Phase 2 — Distributed Scale, Resilience & Viral Sharing

- **Multi-Pod Load Balancer Setup:** `infra/nginx/nginx.conf` + `docker-compose.scale.yml` running 3x NestJS pods behind NGINX with sticky WS handshakes, Redis Pub/Sub, and k6 load verification.
- **Offline Umpire Buffer:** Queue `score_point` events locally in Zustand/AsyncStorage if gym WiFi drops, auto-reconcile via monotonic `sequence` on reconnect.
- **Push Notifications (Expo Push via BullMQ):** Notify players when they are **On Deck** or **Assigned to Court X**.
- **Shareable Match Victory Cards:** Generate crisp PNG receipts ("I defeated X 21-15") via BullMQ worker + Supabase Storage.
- **Nearby Public Rooms:** Geolocation radius search (indexed bounding box / PostGIS) for active open games nearby.

### Phase 3 — Club Operations, Observability & Monetization

- **Shuttlecock & Court Fee Splitter:** Track tubes used + per-game/equal split ledger inside a session (Paid/Unpaid status).
- **Persistent Clubs / Venues:** Recurring weekly club nights, club-wide seasonal rankings, and member rosters.
- **Full Observability Stack:** OpenTelemetry + Prometheus + Grafana dashboards + Read Replica routing for global analytics.

---

## Verification Plan

### Automated Tests

1. **DSA, BWF Rules & Rating Unit Tests (`packages/shared` & `apps/api`):**
   - `pnpm --filter api test` — Jest unit tests covering Min-Heap + bounded 2v2 matchmaking fairness, repeat-partner decay, BWF 21/30/Best-of-3 win-by-2 & 30-cap edge cases, cross-set Undo stack, and ELO/Glicko rating updates.
2. **Backend Integration & Distributed Concurrency Tests (`apps/api`):**
   - `pnpm --filter api test:e2e` — Supertest + Socket.IO client integration tests verifying concurrent `match:claim_umpire` across **2 separate NestJS instances** (exactly 1 succeeds, 2nd receives `409 Conflict`), idempotent `expectedSequence` scoring, Redis `ZSET` rank consistency, and atomic `COMPLETED` transactions updating ELO, session stats, and `HeadToHead`.
3. **Load Balancer & Horizontal Scale Test (`infra/k6/load-test.js`):**
   - Spin up `docker-compose.scale.yml` (NGINX LB + 3 NestJS pods + Redis + Postgres) and run **k6** simulating 500+ concurrent WebSocket users across 25 multi-court rooms, verifying `<100ms` p95 cross-pod broadcast latency, zero dropped score ticks during pod restart/draining, and `0%` duplicate umpire locks.

### Manual Verification

- **Multi-Device Courtside Walkthrough:** Run the load-balanced cluster + Expo across multiple devices (simulator + Expo Web + physical phone via Expo Go). Create a Ranked 2-court room with 6 authenticated players + 2 walk-in guests, trigger Auto-Queue Doubles, override a slot as Queuemaster, launch both courts, claim Umpire from a third device, score a full game to `21-19` (including Undo at `20-19`), confirm result, and verify live cross-pod latency, Session/Weekly Leaderboards, and H2H updates.

---

## Learning & Collaboration Protocol (Guided Build Mode)

During every build step, feature, refactor, or debugging session on **ESmash**, development follows a structured **Teach-As-We-Build** cadence:

1. **What Happened:** Clear summary of the change, behavior, bug root cause, or test result observed.
2. **How It Happened:** Step-by-step trace of the exact execution flow (e.g., Client → NGINX LB → NestJS Pod → Redis Lock / Pub/Sub → Postgres Transaction → WebSocket Broadcast) and which files/symbols performed the work.
3. **Why & DSA / Distributed Systems Concept:** Explicit explanation of the underlying algorithm, Big-O tradeoff, concurrency guard, or scaling pattern applied (e.g., why a Min-Heap + bounded search was chosen over naive loops, why a Redis `ZSET` replaces repeated SQL sorting, or why sticky handshakes + Pub/Sub prevent split-brain sockets).
4. **Small, Digestible Milestones:** Build and verify one focused slice at a time (run tests, inspect logs/Redis/SQL) before moving to the next layer.
