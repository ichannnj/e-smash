# ESmash Codebase Map

Compact router for agents. Check here + `graphify query "<topic>"` before scanning directories or reading `plan.md`.

## Backend API (`apps/api/src/`)

- **Entry & Wiring:** `main.ts` (Fastify + Socket.IO), `app.module.ts`
- **Prisma (`prisma/`):** `prisma.module.ts`, `prisma.service.ts`; schema at `apps/api/prisma/schema.prisma`
  - Enums: `SkillTier`, `RoomVisibility`, `RoomStatus`, `ParticipantRole`, `ParticipantQueueStatus`, `MatchFormat`, `MatchType`, `MatchStatus`
  - Models: `User`, `Room`, `Court`, `RoomParticipant`, `Match`, `MatchPlayer`, `ScoreEvent`, `HeadToHead`
- **Redis (`redis/`):** `redis.module.ts`, `redis.service.ts`, `redlock.service.ts` (Lua CAS locks)
- **Auth (`auth/`):** `supabase-token.verifier.ts` (HS256 + JWKS), `supabase-jwt.guard.ts`, `current-user.decorator.ts`, `auth.controller.ts`, `auth.service.ts`
- **Rooms (`rooms/`):** `rooms.controller.ts`, `rooms.gateway.ts`, `rooms.service.ts` (CRUD/snapshots/end), `room-court.service.ts` (court add/launch), `room-membership.service.ts` (join/leave/delegateRole)
- **Queue (`queue/`):** `queue.controller.ts`, `queue.service.ts`, `min-heap.ts` (wait-priority), `matchmaker.ts` (bounded $k=8$ 2v2 optimizer)
- **Matches (`matches/`):** `matches.controller.ts`, `matches.service.ts` (getMatch/scorePoint/undoPoint), `match-umpire.service.ts` (Redlock claim/release), `match-finalization.service.ts` (confirm/finalize), `matches.confirm-queue.ts` (BullMQ 60s timer)
- **Stats (`stats/`):** `stats.controller.ts`, `stats.service.ts` (ZSET leaderboards + HeadToHead), `rating.ts` (Glicko-2/ELO hybrid)
- **Health (`health/`):** `health.controller.ts`
- **E2E Tests (`apps/api/test/`):** `health`, `auth`, `rooms`, `queue`, `matches`, `stats` `.e2e-spec.ts`

## Shared Contracts & Engine (`packages/shared/src/`)

- `index.ts` (barrel)
- `bwf/constants.ts`, `bwf/engine.ts` (pure BWF scoring & undo state machine)
- `contracts/api.ts`, `contracts/events.ts` (REST & Socket.IO DTOs)

## Mobile & Web (`apps/mobile/`)

- **Routes (`app/`):** `_layout.tsx`, `index.tsx`, `(auth)/login.tsx`, `(auth)/onboarding.tsx`, `(tabs)/_layout.tsx`, `(tabs)/index.tsx`, `(tabs)/leaderboards.tsx`, `(tabs)/stats.tsx`, `(tabs)/profile.tsx`, `room/[id]/index.tsx`, `match/[id]/index.tsx`
- **Components (`src/components/`):** `DesktopNavBar.tsx`, `HostSessionModal.tsx`, `LoginArtwork.tsx`, `RoomQueueSection.tsx`, `RoomUpNextCard.tsx`
- **State & Networking (`src/`):** `auth/session.ts` (Supabase lifecycle, OAuth/OTP, callback exchange), `auth/callback.ts`, `stores/createAuthStore.ts`, `stores/authStore.ts`, `stores/roomStore.ts`, `lib/api.ts` (401 refresh/retry), `lib/supabase.ts`, `lib/env.ts`, `sockets/roomSocket.ts`

## ADRs (`docs/adr/`)

- `0001-environment-branching-promotion.md` — `dev` -> `staging` -> `pre-production` -> `main` + hotfix back-merge
- `0002-nestjs-prisma-api-boundary.md` — All mutations go through NestJS (no direct client PostgREST writes)
- `0003-stateless-cluster-redis-fabric.md` — Stateless API pods + Redis/BullMQ/Redlock
- `0004-club-session-separation.md` — Persistent `Club` vs single-session `Room` separation
- `0005-dual-theme-semantic-tokens.md` — NativeWind v4 Light/Dark semantic tokens + 2+1 palette + reactive JS hook
- `0006-client-side-share-card-rendering.md` — Client-side 9:16 Share Cards & Transparent Story Stickers via OS Share Sheet
- `0007-ranked-integrity-and-guest-isolation.md` — Walk-in Guest isolation from Global Elo/Weekly Leaderboard + active-participant match/confirm authority
