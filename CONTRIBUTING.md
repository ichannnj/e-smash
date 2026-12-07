# Contributing to ESmash

Thank you for contributing to **ESmash**. This guide covers local setup, branching, commits, and verification standards.

---

## Prerequisites

- **Node.js** `>= 22.0.0`
- **pnpm** `12.x` (`corepack enable` or `npm i -g pnpm`)
- **Docker** & **Docker Compose** (for local PostgreSQL 16 and Redis 7)
- **GitHub CLI (`gh`)** (for issue/PR workflows)

---

## Local Setup

```bash
# 1. Install workspace dependencies & Husky hooks
pnpm install

# 2. Start local Postgres 16 + Redis 7
docker compose -f infra/docker-compose.yml up -d --wait

# 3. Configure environment files
cp apps/api/.env.example apps/api/.env
cp apps/mobile/.env.example apps/mobile/.env

# 4. Generate Prisma client & push schema to local Postgres
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma db push

# 5. Run full quality check
pnpm turbo lint typecheck test build
```

---

## Branching & Promotion Flow

ESmash uses a 4-tier environment promotion model:

| Branch           | Purpose                        | PRs Accepted From                                                                                          | Merge Method              |
| :--------------- | :----------------------------- | :--------------------------------------------------------------------------------------------------------- | :------------------------ |
| `dev`            | Active integration             | `feat/*`, `fix/*`, `chore/*`, `docs/*`, `refactor/*`, `test/*`, `ci/*`, `hotfix/*`, `staging` (back-merge) | Squash & Merge            |
| `staging`        | QA & integration               | `dev`, `hotfix/*`, `pre-production` (back-merge)                                                           | Merge Commit              |
| `pre-production` | Release candidate & load tests | `staging`, `hotfix/*`, `main` (back-merge)                                                                 | Merge Commit              |
| `main`           | Production                     | `pre-production`, `hotfix/*`                                                                               | Merge Commit + SemVer Tag |

### Creating a Feature Branch

```bash
git checkout dev
git pull origin dev
git checkout -b feat/12-matchmaking-heap
```

### Commit Convention

All commits and PR titles targeting `dev` must follow **Conventional Commits** (enforced by `commitlint` + CI):

- `feat(api): add min-heap matchmaking queue`
- `fix(mobile): prevent double-tap score emit`
- `chore(ci): cache pnpm store in workflows`
- `docs(adr): record stateless redis fabric decision`

---

## Quality Gates

- **Pre-commit:** `lint-staged` formats and lints staged files.
- **Commit-msg:** `commitlint` validates Conventional Commit format.
- **Pre-push:** Blocks accidental direct pushes to `main`, `pre-production`, `staging`, and `dev`, and runs affected `typecheck` + `test`.
- **Pull Request CI:** Runs Branch Guard, Turborepo `lint`/`typecheck`/`test`/`build`, Prisma validation, Postgres+Redis E2E tests, and security/secret scans.
