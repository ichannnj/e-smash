# ESmash — Agent & Engineering Constitution

**ESmash** is a horizontally scalable badminton queueing, live scoring, and rivalry platform built with **Expo (iOS / Android / Web)**, **NestJS + Fastify + Socket.IO**, **Prisma + Supabase PostgreSQL**, and **Redis + BullMQ**.

- Codebase router (read first): [codebase-map.md](file:///home/ichannnj/orca/e-smash/docs/agents/codebase-map.md)
- Visual design system: [DESIGN.md](file:///home/ichannnj/orca/e-smash/DESIGN.md)
- Ubiquitous language: [GLOSSARY.md](file:///home/ichannnj/orca/e-smash/GLOSSARY.md)
- Architectural decisions: [docs/adr/](file:///home/ichannnj/orca/e-smash/docs/adr/)
- Deep blueprint (reference only — query via `rg -n` or `graphify section`, never read in full): [plan.md](file:///home/ichannnj/orca/e-smash/plan.md)

---

## Core Architectural Invariants

1. **Stateless API Pods:** Store all durable match, queue, lock, and leaderboard state in **Redis** or **PostgreSQL**. Every NestJS pod is disposable behind an L7 load balancer.
2. **NestJS + Prisma Write Boundary:** Mobile and web clients authenticate via Supabase Auth JWTs and perform **all** mutations through NestJS REST/WebSocket endpoints—never direct PostgREST writes.
3. **Distributed Concurrency & Idempotency:** Guard court launches and umpire claims with atomic Redis Lua CAS locks + fencing tokens. Guard live scoring taps with monotonic `ScoreEvent.sequence` (`expectedSequence`).
4. **Complexity-Bounded DSA:** Keep matchmaking (`Min-Heap` + bounded $k=8$ 2v2 search), `ZSET` leaderboards, and canonical `HeadToHead` (`min(A,B), max(A,B)`) lookups within their documented Big-O budgets.
5. **Vocabulary Consistency:** Use canonical terms from [GLOSSARY.md](file:///home/ichannnj/orca/e-smash/GLOSSARY.md) across code, Prisma models, tests, and GitHub issues.
6. **UI Styling & Craft (NativeWind + `impeccable`):** Always use NativeWind (`className` Tailwind utilities) and load the `impeccable` skill (reading `reference/craft-floor.md` before UI edits and honoring [DESIGN.md](file:///home/ichannnj/orca/e-smash/DESIGN.md)) for every UI/UX component, screen, or visual change.
7. **File Size Discipline (~350 LOC Max):** Keep every source file concise and modular (enforced via ESLint `max-lines` at 350 non-blank/non-comment lines). Split larger files into focused collaborators.
8. **Knowledge Graph Hygiene:** When `graphify-out/graph.json` exists, prefer [codebase-map.md](file:///home/ichannnj/orca/e-smash/docs/agents/codebase-map.md) + `graphify query "<topic>"` / `explain` over broad file scans. Refresh once before finishing a feature/refactor (`pnpm graph:update`, or `pnpm graph:rebuild` after deletions; `.husky/post-commit` also updates on commit).

---

## Token-Efficient Execution & Verification

- **Surgical Reads:** Locate symbols first with `graphify query` or `rg -n`, then `read_file` only the relevant line range. Never dump `plan.md` or `GRAPH_REPORT.md` wholesale.
- **Verification Cadence:** During iteration, run targeted unit tests + `pnpm verify:fast` (`--affected --output-logs=errors-only`). Before opening a PR, run `pnpm verify:ci` (plus `pnpm test:e2e` when touching API, Prisma, or Redis).
- **Subagent Model Tiering:** Use `flash` / `flash_lite` (or `research`) for file discovery, log triage, and docs lookups. Reserve primary/high models for distributed locking, Prisma transactions, architecture, and `/code-review`.
- **Concise Output Default:** Keep routine status/completion replies short (summary, files touched, verification). Use the full 4-section `esmash-teach-as-we-build` format only when the user runs `/teach` or asks for an explanation.

---

## Step-by-Step Development Workflow

1. **Align & Research:** Read [GLOSSARY.md](file:///home/ichannnj/orca/e-smash/GLOSSARY.md) and relevant [docs/adr/](file:///home/ichannnj/orca/e-smash/docs/adr/). Use `/grill-me` or `/grill-with-docs` for branching decisions; `/research` for library verification.
2. **Spec & Ticket:** Author specs with `/to-spec`, slice into vertical tickets with `/to-tickets`, and triage with `/triage`.
3. **Branch from `dev`:** Pull `dev` and create `feat/<issue>-<slug>`, `fix/<issue>-<slug>`, `chore/<issue>-<slug>`, `docs/<issue>-<slug>`, or `test/<issue>-<slug>`. Reserve `hotfix/*` for urgent fixes from `main`.
4. **Implement (TDD & Deep Modules):** Build vertical slices with `/tdd` and `/codebase-design`. Always load `impeccable` (plus `expo-*`) for any UI/UX change; load other domain skills only when relevant (`esmash-realtime-locking` + `redis-patterns`, `prisma-*` + `supabase-postgres-best-practices`).
5. **Verify & Review:** Run `pnpm verify:ci` (and `pnpm test:e2e` if backend), format commit messages as Conventional Commits (`type(scope): subject`, e.g., `feat(mobile): ...`, `fix:`, `chore:`) so `.husky/commit-msg` (`commitlint`) passes, run `/code-review`, and open a PR to `dev` using `/pr` (`Closes #<issue>`).
6. **Promote:** Follow `esmash-release-promotion` (`dev` → `staging` → `pre-production` → `main`), back-merging `hotfix/*` down to `dev`.

---

## Agent Tracking & Domain Docs

- **Issue tracker:** `ichannnj/e-smash` GitHub Issues via `gh` CLI — see [issue-tracker.md](file:///home/ichannnj/orca/e-smash/docs/agents/issue-tracker.md).
- **Triage labels:** Canonical 5 roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`) — see [triage-labels.md](file:///home/ichannnj/orca/e-smash/docs/agents/triage-labels.md).
- **Domain docs:** Single-context layout (`GLOSSARY.md` + `docs/adr/`) — see [domain.md](file:///home/ichannnj/orca/e-smash/docs/agents/domain.md).
