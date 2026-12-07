# ESmash — Agent & Engineering Constitution

**ESmash** is a horizontally scalable badminton queueing, live scoring, and rivalry platform built with **Expo (iOS / Android / Web)**, **NestJS + Fastify + Socket.IO**, **Prisma + Supabase PostgreSQL**, and **Redis + BullMQ**.

- Architecture & roadmap: [plan.md](file:///home/ichannnj/orca/e-smash/plan.md)
- Ubiquitous language: [GLOSSARY.md](file:///home/ichannnj/orca/e-smash/GLOSSARY.md)
- Architectural decisions: [docs/adr/](file:///home/ichannnj/orca/e-smash/docs/adr/)

---

## Core Architectural Invariants

1. **Stateless API Pods:** Store all durable match, queue, lock, and leaderboard state in **Redis** or **PostgreSQL**. Every NestJS pod is disposable and horizontally scalable behind an L7 load balancer.
2. **NestJS + Prisma Write Boundary:** Mobile and web clients authenticate via Supabase Auth JWTs and perform **all** mutations through NestJS REST/WebSocket endpoints. Clients never write directly to Postgres via PostgREST.
3. **Distributed Concurrency & Idempotency:** Guard court launches and umpire claims with atomic Redis Lua CAS locks + fencing tokens. Guard live scoring taps with monotonic `ScoreEvent.sequence` checks (`expectedSequence`).
4. **Complexity-Bounded DSA:** Keep matchmaking (`Min-Heap` + bounded $k=8$ 2v2 search), `ZSET` leaderboards, and canonical `HeadToHead` (`min(A,B), max(A,B)`) lookups within their documented Big-O budgets in [plan.md](file:///home/ichannnj/orca/e-smash/plan.md).
5. **Vocabulary Consistency:** Use canonical terms from [GLOSSARY.md](file:///home/ichannnj/orca/e-smash/GLOSSARY.md) across code, Prisma models, tests, and GitHub issues.
6. **UI Styling (Always NativeWind):** For every UI component and screen developed, **ALWAYS use NativeWind** (`className` Tailwind utilities) for styling.
7. **File Size Discipline (~350 LOC Max):** Keep every source file concise and modular, targeting **around 350 lines of code or fewer per file**; split larger files into focused components, hooks, or services.
8. **Knowledge Graph Auto-Update (Graphify):** Whenever any code file is created, edited, deleted, or the file structure changes, **ALWAYS run `pnpm graph:update`** (or `GRAPHIFY_FORCE=1 graphify update .` after deletions/refactors) before finishing the task so `graphify-out/` stays current. When `graphify-out/graph.json` exists, prefer `graphify query "<question>"` / `graphify path` / `graphify explain` for codebase lookups to save tokens.

---

## Step-by-Step Development Workflow

Follow this end-to-end cadence for every feature, bugfix, or infrastructure change:

1. **Align & Research:**
   - Read [GLOSSARY.md](file:///home/ichannnj/orca/e-smash/GLOSSARY.md) and relevant [docs/adr/](file:///home/ichannnj/orca/e-smash/docs/adr/) before exploring or designing.
   - Use `/grill-me` or `/grill-with-docs` when requirements branch or design decisions need resolution.
   - Use `/research` to verify third-party APIs or library behavior against primary sources.
2. **Spec & Ticket:**
   - Turn approved feature designs into GitHub spec issues using `/to-spec`.
   - Decompose specs into small, vertical tracer-bullet tickets with explicit `--blocked-by` edges using `/to-tickets`.
   - Keep issue states clean with `/triage`.
3. **Branch from `dev`:**
   - Pull latest `dev` and create a descriptive branch: `feat/<issue>-<slug>`, `fix/<issue>-<slug>`, `chore/<issue>-<slug>`, `docs/<issue>-<slug>`, or `test/<issue>-<slug>`.
   - Reserve `hotfix/<issue>-<slug>` strictly for urgent production fixes branched from `main`.
4. **Implement (TDD & Deep Modules):**
   - Build vertical slices using `/tdd` (red-green-refactor) and `/codebase-design` (small interfaces, testable seams).
   - For real-time locking, Redis, or BullMQ work, load the `esmash-realtime-locking` and `redis-patterns` skills.
   - For Postgres/Prisma changes, load `prisma-client-api`, `prisma-database-setup`, and `supabase-postgres-best-practices`.
   - For Expo UI/navigation/data changes, load the relevant `expo-*` skills.
5. **Verify Locally:**
   - Run `pnpm turbo lint typecheck test build` (plus `pnpm --filter api test:e2e` when touching API, Prisma, or Redis).
   - Confirm `git diff` is clean and all new files follow workspace conventions.
6. **Review & Open PR to `dev`:**
   - Run `/code-review` (Standards + Spec axes) before opening a PR.
   - Draft the PR description using `/pr` (visual summary, before/after verification evidence, one-way vs two-way door merge danger) targeting `dev` and linking `Closes #<issue>`.
   - Squash-merge once CI checks pass.
7. **Promote Across Environments:**
   - Follow `esmash-release-promotion`: `dev` → `staging` → `pre-production` → `main` via Promotion PRs (merge commits), with Release Please cutting SemVer tags and `CHANGELOG.md` on `main`.
   - Back-merge any `hotfix/*` merged into `main` down through `pre-production` → `staging` → `dev`.

---

## Guided Build Cadence (Teach-As-We-Build)

When building features or debugging with the user, follow the `esmash-teach-as-we-build` skill:

1. **What Happened** (concise summary of change/result)
2. **How It Happened** (exact execution trace across client, LB, NestJS, Redis, Postgres)
3. **Why & DSA / Distributed Systems Concept** (tradeoffs, Big-O, concurrency guard)
4. **Next Small Milestone** (verified slice before moving on)

---

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues for `ichannnj/e-smash` using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical 5 triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` at repo root + `docs/adr/`). See `docs/agents/domain.md`.
