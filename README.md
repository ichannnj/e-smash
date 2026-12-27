<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/esmash-wordmark-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/esmash-wordmark-light.svg" />
    <img alt="ESmash" src="docs/assets/esmash-wordmark-dark.svg" width="520" />
  </picture>

<br /><br />

  <p><strong>Badminton queueing, live scoring, and club rivalry platform.</strong><br />
  Single Expo codebase for iOS, Android, and Web—backed by stateless NestJS + Fastify + Socket.IO,<br />
  PostgreSQL (Prisma), and Redis (BullMQ + Lua locks).</p>

  <p>
    <img alt="Expo SDK 52" src="https://img.shields.io/badge/Expo-SDK%2052-000020?style=for-the-badge&logo=expo&logoColor=white" />
    <img alt="NestJS 11 + Fastify" src="https://img.shields.io/badge/NestJS-11%20%2B%20Fastify-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" />
    <img alt="PostgreSQL Prisma" src="https://img.shields.io/badge/PostgreSQL-Prisma-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" />
    <img alt="Redis BullMQ + Redlock" src="https://img.shields.io/badge/Redis-BullMQ%20%2B%20Redlock-DC382D?style=for-the-badge&logo=redis&logoColor=white" />
    <br />
    <img alt="TypeScript 5.8" src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
    <img alt="NativeWind v4 + Tailwind" src="https://img.shields.io/badge/NativeWind-v4%20%2B%20Tailwind-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" />
    <img alt="Supabase Auth" src="https://img.shields.io/badge/Supabase-Auth-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" />
    <br />
    <img alt="Socket.IO Realtime" src="https://img.shields.io/badge/Socket.IO-Realtime-010101?style=for-the-badge&logo=socketdotio&logoColor=white" />
    <img alt="Turborepo Monorepo" src="https://img.shields.io/badge/Turborepo-Monorepo-EF4444?style=for-the-badge&logo=turborepo&logoColor=white" />
  </p>
</div>

---

ESmash replaces the gym whiteboard during open-play sessions: players join a room with a 6-character code, get balanced onto courts as they open up, score matches point-by-point in real time, and track session, club, and weekly standings afterward.

All state lives in PostgreSQL and Redis so API containers stay stateless. Mobile and web clients talk to Supabase only for authentication and send every read/write through the NestJS API.

## What's in the Repo

```text
apps/
  api/          NestJS 11 + Fastify + Socket.IO backend, Prisma schema & migrations
  mobile/       Expo 52 (iOS, Android, Web) client using Expo Router & NativeWind v4
packages/
  shared/       Shared BWF scoring engine, Zod schemas, REST DTOs, and Socket.IO event contracts
infra/
  docker-compose.yml   Local Postgres 16 and Redis 7
  nginx/nginx.conf     Example multi-pod reverse proxy with sticky WebSocket upstream (ip_hash)
tests/
  e2e-web/      Playwright web smoke suite (@smoke)
  load/         k6 smoke and release-candidate load/WebSocket scripts
docs/
  adr/          Architecture Decision Records (0001-0007)
  agents/       Codebase map, issue tracker & triage conventions
  learn/        Engineering notes (e.g., idle Redis command exhaustion write-up)
  research/     Design and technical research docs
  runbooks/     Operational runbooks (production auth setup)
```

## Architecture

```mermaid
flowchart LR
  Clients["Expo Client\n(iOS / Android / Web)"]
  SupaAuth["Supabase Auth\n(JWT issuer)"]
  LB["Load Balancer / Nginx\n(sticky Socket.IO)"]
  API["NestJS + Fastify API\n(stateless pods)"]
  PG["PostgreSQL\n(Prisma ORM)"]
  Redis["Redis\n(locks, ZSETs, BullMQ,\nSocket.IO adapter)"]
  Push["Expo Push Service"]

  Clients -->|sign in| SupaAuth
  Clients -->|REST + JWT / Socket.IO| LB
  LB --> API
  API -->|verify via JWKS or HS256| SupaAuth
  API --> PG
  API --> Redis
  API -->|court call & match alerts| Push
```

Key boundaries (details in `docs/adr/`):

- **Write boundary (`0002`):** Clients never hit PostgREST directly. All mutations go through NestJS controllers validated with Zod (`ZodValidationPipe`) and persisted via Prisma.
- **Stateless API (`0003`):** Sessions, locks, queues, leaderboards, and delayed timers live in Redis or Postgres. When running multiple API pods, set `SOCKET_IO_REDIS_ADAPTER=true` to enable the `@socket.io/redis-adapter` and cross-pod BullMQ wakeups.
- **Clubs vs Rooms (`0004`):** A `Club` is a persistent group (`PUBLIC` or `PRIVATE`) with an invite code and cumulative member stats. A `Room` is a single badminton session (standalone or attached to a `Club`) with its own courts, queue, and join code.
- **Ranked integrity & guests (`0007`):** Walk-in guests (`userId = null`) participate normally in session and club leaderboards, and can claim their history later via a `guestClaimCode`. Any match containing a walk-in guest is excluded from global user ratings and the weekly leaderboard so unverified accounts cannot skew global rankings.
- **Dual theme (`0005`) & client-side share cards (`0006`):** UI uses NativeWind v4 semantic tokens for dark (default) and light themes. Share cards and transparent story stickers are rendered client-side (`react-native-view-shot` on native, HTML Canvas on web) rather than on a server headless browser.

## How the Core Flows Work

### Matchmaking & Queue

Waiting players live in a room with a `queueStatus` (`WAITING`, `ON_DECK`, `PLAYING`, `PAUSED`, `LEFT`).

- `MinHeap` (`apps/api/src/queue/min-heap.ts`) orders `WAITING` players by longest wait time (`queuedSince`), tie-breaking on fewest `gamesPlayed` in the session, then `userId`.
- `findBestDoublesMatch` (`apps/api/src/queue/matchmaker.ts`) takes the top `k = 8` candidates from the heap and evaluates all `C(8, 4) * 3 = 210` possible 2v2 splits. It picks the lowest-cost match using weights for team rating difference (`1.0`), internal team skill gap (`0.4`), repeat partner penalty (`150`), repeat opponent penalty (`60`), and wait-time bonus (`0.15/sec`).
- Queuemasters (`HOST_QM` and `CO_QM`) can bench/unbench players, generate matches automatically, build manual matches, or override `UP_NEXT` lineups (`isQmOverridden = true`).

### Court Call, Umpiring & Live Scoring

Match lifecycle:

```mermaid
stateDiagram-v2
  [*] --> UP_NEXT
  UP_NEXT --> COURT_CALL: QM calls court (requireCourtCheckIn = true)
  UP_NEXT --> LIVE: QM launches directly
  COURT_CALL --> LIVE: all human players lock in
  COURT_CALL --> UP_NEXT: QM cancels call
  LIVE --> PENDING_CONFIRM: winning score reached
  PENDING_CONFIRM --> COMPLETED: authorized confirm or 60s timer expiry
  PENDING_CONFIRM --> LIVE: losing team disputes / undoes winning point
  UP_NEXT --> CANCELLED
  LIVE --> CANCELLED
```

- **Court Call:** When `requireCourtCheckIn` is enabled on a room, calling a match onto a court opens a timed readiness window (`callDeadline`, tracked via `callAttempt`). Human players tap to lock in; walk-in guests auto-confirm (and can also be toggled via `guest-lock-in`). Once every eligible human player locks in, the match automatically flips to `LIVE`. If the timer expires, the QM is alerted and can extend or cancel.
- **Umpire lock:** Scoring requires holding an exclusive Redis mutex (`lock:umpire:{matchId}`) implemented with `SET ... PX ... NX` and Lua compare-and-delete/extend scripts (`apps/api/src/redis/redlock.service.ts`). This avoids split-brain score edits across pods.
- **Scoring & Undo:** The pure BWF state machine in `packages/shared/src/bwf/engine.ts` runs identically on client and server. Supported formats:
  - `SINGLE_SET_21` (21 target, win by 2, cap 30)
  - `SINGLE_SET_30` (30 target, sudden death)
  - `BWF_BEST_OF_3` (21 target, win by 2, cap 30, best of 3 sets)
- **Optimistic concurrency:** Every `score` and `undo` mutation supplies `expectedSequence` and appends a `ScoreEvent` row keyed by `(matchId, sequence)`. Mismatched sequences are rejected so double-taps and stale offline reconnects cannot corrupt the scoreboard.
- **Confirmation window:** Reaching a winning score moves the match to `PENDING_CONFIRM` and schedules a 60-second BullMQ timer. In ranked rooms, an authorized confirmer is a losing-team player or a non-playing QM (winners cannot self-confirm alone). Once confirmed or expired, stats, ratings, leaderboards, and head-to-head rows update inside one database transaction.

### Ratings, Leaderboards & Head-to-Head

- **Ratings:** `computeTeamEloDeltas` (`apps/api/src/stats/rating.ts`) computes team-average Elo deltas with `kFactor = 32` independently for singles and doubles, seeded from `SkillTier` (`BEGINNER` 1000, `INTERMEDIATE` 1250, `ADVANCED` 1550, `PRO` 1850). Note: `User` already carries `singlesRd` and `doublesRd` columns for a planned Glicko-2 upgrade, but the current implementation uses Elo only.
- **Leaderboards:**
  - _Session_ — per-room standings, including walk-in guests.
  - _Club_ — cumulative standings and club-scoped ratings across all sessions hosted in a club.
  - _Weekly_ — global ISO-week standings backed by Redis sorted sets (`leaderboard:weekly:{YYYY-Www}`) for ranked, guest-free matches.
- **Head-to-Head (Beat List):** Stored in `HeadToHead` keyed by canonical lexicographical order (`playerAId < playerBId`), `matchType`, and optional `clubId` for direct pair lookups.

### Notifications & Share Cards

- **Alerts:** Real-time Socket.IO events (`court:call`, `match:near_end`, `match:finished`) are paired with queued Expo Push notifications (`apps/api/src/notifications/`) for registered iOS/Android `DevicePushToken`s. Near-end reminders latch once per clinching set via `nearEndAlertedSet`.
- **Share Cards:** Exported at `1080x1920` (9:16) with Instagram/Facebook Stories safe zones (`top: 280px`, `side: 72px`, `bottom: 400px`) for weekly/session/club leaderboards, match results, rivalries, and club session recaps. Transparent story stickers are included as presets alongside dark/light posters. QR codes are encoded directly in client SVG/canvas.

## Client App (`apps/mobile`)

Built with Expo 52, Expo Router 4 (typed routes), TanStack Query, Zustand, and NativeWind v4.

- **Tabs:** `Home`, `Stats`, `Rankings`, `Profile`
- **Other routes:** `/(auth)/login`, `/(auth)/onboarding`, `/auth/callback`, `/room/[id]`, `/match/[id]`, `/club/[id]`, `/account/edit-profile`, `/account/security`
- **Auth:** Currently email + password through Supabase Auth (with dev quick-switch gated behind `EXPO_PUBLIC_ENABLE_DEV_AUTH=true` in non-production builds). Native session tokens are encrypted/chunked in SecureStore via `LargeSecureStore` (`apps/mobile/src/lib/authStorage.ts`).
- **Search:** Client-side leaderboard filtering uses a prefix trie (`apps/mobile/src/lib/playerSearchTrie.ts`) for `O(L)` lookup by full name or word token.
- **Design tokens:** See `DESIGN.md` for the color system, typography scale, spacing, and dual-theme rules.

## API & Realtime Surface

### REST Endpoints (`apps/api/src/`)

| Group   | Routes                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health  | `GET /health/live`, `GET /health/ready`                                                                                                                                                                                                                                                                                                                                                                                                        |
| Auth    | `POST /auth/dev-token`, `GET /auth/me`, `PATCH /auth/me`, `DELETE /auth/me`, `POST /auth/onboarding`, `POST /auth/claim-guest`, `POST /auth/push-tokens`, `DELETE /auth/push-tokens`                                                                                                                                                                                                                                                           |
| Clubs   | `GET /clubs`, `POST /clubs`, `POST /clubs/join`, `GET /clubs/:id`, `GET /clubs/:id/leaderboard`, `GET /clubs/:id/head-to-head`, `GET /clubs/:id/activity`, `GET /clubs/:id/recap/:roomId`, `POST /clubs/:id/leave`, `PATCH /clubs/:id/members/:memberId/role`                                                                                                                                                                                  |
| Rooms   | `GET /rooms`, `POST /rooms`, `POST /rooms/join`, `GET /rooms/:id`, `PATCH /rooms/:id`, `POST /rooms/:id/end`, `POST /rooms/:id/leave`, `POST /rooms/:id/courts`, `POST /rooms/:id/courts/:courtId/call`, `POST /rooms/:id/courts/:courtId/launch`, `PATCH /rooms/:id/participants/:participantId/role`, `POST /rooms/:id/guests`, `GET /rooms/:id/guests/:participantId/claim-code`, `POST /rooms/:id/guests/:participantId/rotate-claim-code` |
| Queue   | `GET /rooms/:roomId/queue`, `PATCH /rooms/:roomId/queue/bench/:userId`, `POST /rooms/:roomId/queue/generate`, `POST /rooms/:roomId/queue/manual`, `PATCH /rooms/:roomId/queue/up-next/:matchId`, `DELETE /rooms/:roomId/queue/up-next/:matchId`                                                                                                                                                                                                |
| Matches | `GET /matches/:matchId`, `POST /matches/:matchId/umpire/claim`, `POST /matches/:matchId/umpire/release`, `POST /matches/:matchId/score`, `POST /matches/:matchId/undo`, `POST /matches/:matchId/confirm`, `POST /matches/:matchId/lock-in`, `POST /matches/:matchId/guest-lock-in`, `POST /matches/:matchId/court-call/extend`, `POST /matches/:matchId/court-call/cancel`                                                                     |
| Stats   | `GET /stats/leaderboards/session/:roomId`, `GET /stats/leaderboards/weekly`, `GET /stats/head-to-head`                                                                                                                                                                                                                                                                                                                                         |

### Socket.IO Events (`packages/shared/src/contracts/events.ts`)

Authenticated connections join `user:{userId}` automatically on handshake. Clients then subscribe to `room:{roomId}` or `match:{matchId}` channels.

- **Client -> Server:** `room:join`, `match:join`, `match:leave`, `queue:toggle_status`, `qm:override_up_next`, `match:claim_umpire`, `match:score_point`, `match:undo_point`
- **Server -> Client:** `room:snapshot`, `court:call`, `court:call_updated`, `court:match_started`, `match:near_end`, `match:finished`, `match:score_updated`, `match:completed`

## Data Model

Schema lives in `apps/api/prisma/schema.prisma` (PostgreSQL):

- `User` — player profile, `skillTier`, `singlesRating`/`doublesRating`, `singlesRd`/`doublesRd`, soft-delete `deletedAt` (email stays in Supabase Auth, never duplicated here)
- `DevicePushToken` — Expo push tokens per user and platform (`IOS`, `ANDROID`)
- `Club`, `ClubMember` — persistent clubs, invite codes, roles (`OWNER`, `ADMIN`, `MEMBER`), cumulative stats & club ratings
- `Room`, `Court`, `RoomParticipant` — session config, join code, court slot (`currentMatchId`), participant role (`HOST_QM`, `CO_QM`, `PLAYER`), queue state, session stats, and walk-in guest claim codes
- `Match`, `MatchPlayer`, `ScoreEvent` — match lifecycle, sets JSON, umpire lock owner, court-call/confirmation deadlines, per-player rating snapshots, append-only scoring log
- `HeadToHead` — canonical rivalry counts globally or scoped to a `Club`

## Local Development

### Prerequisites

- Node.js `>= 22.0.0` (CI and Docker use Node 24)
- pnpm `12.x` (`corepack enable`)
- Docker + Docker Compose (for local Postgres 16 and Redis 7)

### Quick Start

```bash
# 1. Install dependencies & Husky git hooks
pnpm install

# 2. Start local Postgres 16 (5432) and Redis 7 (6379)
docker compose -f infra/docker-compose.yml up -d --wait

# 3. Copy environment templates
cp apps/api/.env.example apps/api/.env
cp apps/mobile/.env.example apps/mobile/.env

# 4. Generate Prisma client & push schema (or apply migrations)
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy

# 5. Optional: seed local data (pass --environment staging for QA accounts)
pnpm --filter api prisma:seed

# 6. Build shared contracts once and start dev servers
pnpm --filter @esmash/shared build
pnpm dev
```

To run apps individually:

```bash
pnpm --filter api dev        # API on http://localhost:3000
pnpm --filter mobile dev     # Expo dev server (iOS / Android / Web)
```

### Environment Variables

**API (`apps/api/.env`)**

| Variable                                      | Notes                                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`, `PORT`                            | Runtime mode and listen port (default `3000`)                                                                |
| `DATABASE_URL`, `DIRECT_URL`                  | Postgres URL (use PgBouncer transaction pooler for `DATABASE_URL` in prod, direct connection for migrations) |
| `REDIS_URL`                                   | Redis connection string                                                                                      |
| `SOCKET_IO_REDIS_ADAPTER`                     | Set `true` only when scaling to multiple API pods (adds 2 Pub/Sub connections)                               |
| `BULLMQ_IDLE_SLEEP_MS`                        | Idle delay before the unified BullMQ worker pauses to zero Redis polling commands (default `10000`)          |
| `REDIS_DEBUG_COMMANDS`                        | Set `true` to log per-command Redis counts every 60s locally                                                 |
| `KEEP_ALIVE_ENABLED`                          | Controls the 5-minute Postgres/HTTP keep-alive timer (default `true`; set `false` to disable)                |
| `SUPABASE_URL`                                | Required for JWKS verification (`ES256`/`RS256`)                                                             |
| `SUPABASE_JWT_SECRET`                         | Legacy `HS256` verification and local `POST /auth/dev-token` login                                           |
| `SUPABASE_SERVICE_ROLE_KEY`                   | Needed for server-side account deletion (`DELETE /auth/me`)                                                  |
| `EXPO_ACCESS_TOKEN`, `EXPO_PUSH_API_BASE_URL` | Optional Expo Push API settings                                                                              |

**Mobile / Web (`apps/mobile/.env`)**

| Variable                                                    | Notes                                                                  |
| ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`                                       | Base URL for REST + Socket.IO (default `http://localhost:3000`)        |
| `EXPO_PUBLIC_APP_URL`                                       | Public web URL used in share links and auth callbacks                  |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Client Supabase Auth credentials (never put the service role key here) |
| `EXPO_PUBLIC_EAS_PROJECT_ID`                                | Required for `getExpoPushTokenAsync` in native builds                  |
| `EXPO_PUBLIC_ENABLE_DEV_AUTH`                               | Set `true` only on non-production builds to show Dev Quick-Switch      |

## Verification & Testing

```bash
# Fast affected check during development
pnpm verify:fast

# Full workspace check (same tasks as CI)
pnpm verify:ci

# Individual checks
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check

# API integration & E2E tests (requires Postgres + Redis running)
pnpm test:e2e

# Expo Web export & Playwright @smoke suite
pnpm --filter mobile build
npx playwright test --grep "@smoke"

# k6 load tests (against a running API)
k6 run -e API_URL=http://localhost:3000 tests/load/smoke.k6.js
k6 run -e API_URL=http://localhost:3000 tests/load/rc-load.k6.js
```

Note on Expo Web exports: static export generates `apps/mobile/dist-web/auth/callback.html`, which CI checks explicitly so web auth callback routing stays intact.

## Engineering Notes

- **Idle Redis command reduction:** Rather than running three separate BullMQ queues constantly polling Redis with `BZPOPMIN`/`EVALSHA`, court-call expiry, match confirmation, and push notifications share a single `JobQueueService` (`apps/api/src/redis/job-queue.service.ts`) that pauses its worker locally once idle and wakes on enqueue (or via Redis Pub/Sub when multi-pod is enabled). See `docs/learn/redis-idle-command-exhaustion.md` for the full breakdown.
- **Health probes:** Point hosting liveness checks at `/health/live`, not `/health/ready`. `/health/ready` pings Postgres and Redis and will keep a free-tier Redis instance busy if polled aggressively.
- **Module size cap:** ESLint enforces `max-lines` at 350 non-blank, non-comment lines so services and screens stay split into smaller modules.
- **Git hooks:** Husky runs `lint-staged` on pre-commit, `commitlint` (Conventional Commits) on commit-msg, blocks direct pushes to protected branches while running affected typecheck/tests on pre-push, and refreshes the local knowledge graph (`graphify`) on post-commit if installed.

## Branching, CI/CD & Releases

ESmash promotes through four branches (`docs/adr/0001-environment-branching-promotion.md`):

| Branch           | Accepts PRs From                                                                                           | Merge Strategy | Environment       |
| ---------------- | ---------------------------------------------------------------------------------------------------------- | -------------- | ----------------- |
| `dev`            | `feat/*`, `fix/*`, `chore/*`, `docs/*`, `refactor/*`, `test/*`, `ci/*`, `hotfix/*`, `staging` (back-merge) | Squash & Merge | Development       |
| `staging`        | `dev`, `hotfix/*`, `pre-production` (back-merge)                                                           | Merge Commit   | Staging           |
| `pre-production` | `staging`, `hotfix/*`, `main` (back-merge)                                                                 | Merge Commit   | Release Candidate |
| `main`           | `pre-production`, `hotfix/*`                                                                               | Merge Commit   | Production        |

GitHub Actions workflows in `.github/workflows/`:

- **`ci.yml`** — Branch/PR guard (enforces promotion matrix + Conventional Commit PR titles to `dev`), Turborepo `lint`/`typecheck`/`test`/`build`, Prisma schema validation + migration diff check, Expo Web export check, Postgres + Redis API E2E suite, `gitleaks` secret scan, and `pnpm audit --prod --audit-level=high`.
- **`cd-api.yml`** — Builds and pushes `ghcr.io/<owner>/e-smash-api` Docker images (`apps/api/Dockerfile`), runs migrations, triggers deploy webhooks when configured, and runs k6 smoke (`staging`) and load + WebSocket (`pre-production`) gates.
- **`cd-mobile-web.yml`** — Exports Expo Web, runs Playwright `@smoke`, uploads build/report artifacts, and publishes or republishes EAS Updates when `EXPO_TOKEN` is configured.
- **`release.yml`** — Release Please SemVer versioning and changelog PRs from `main`.
- **`issue-triage.yml`** — Repository issue triage automation.

For production auth configuration (Render static site rewrites, Supabase redirect URLs, key rotation), follow [docs/runbooks/production-auth.md](docs/runbooks/production-auth.md).

## Further Reading

- [GLOSSARY.md](GLOSSARY.md) — Canonical domain terms (use these in schemas, code, and issues)
- [DESIGN.md](DESIGN.md) — Visual design system and dual-theme tokens
- [CONTRIBUTING.md](CONTRIBUTING.md) — Local setup, branching, and quality gates
- [docs/adr/](docs/adr/) — Architectural decision records
- [docs/runbooks/production-auth.md](docs/runbooks/production-auth.md) — Auth & Render deployment runbook
- [docs/learn/redis-idle-command-exhaustion.md](docs/learn/redis-idle-command-exhaustion.md) — BullMQ idle-sleep deep dive
