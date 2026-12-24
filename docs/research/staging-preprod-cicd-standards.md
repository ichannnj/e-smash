# Staging & Pre-Production CI/CD Standards for ESmash

This document captures primary-source release engineering standards for ESmash's four-tier environment model (`dev` → `staging` → `pre-production` → `main` per [ADR-0001](../adr/0001-environment-branching-promotion.md)).

## Environment Role Matrix

| Branch / Env         | Purpose                                   | Database & Seeding                                                      | Post-Deploy Gates                                                               | Mobile / Web                                            | Concurrency                                                       |
| :------------------- | :---------------------------------------- | :---------------------------------------------------------------------- | :------------------------------------------------------------------------------ | :------------------------------------------------------ | :---------------------------------------------------------------- |
| **`dev`**            | Active integration                        | `prisma migrate deploy` (local/dev)                                     | Unit tests, lint, typecheck, build, API E2E, `prisma migrate diff`              | Expo Web export + `development` EAS channel             | `cancel-in-progress: true` (CI)                                   |
| **`staging`**        | Continuous QA & cross-service integration | `prisma migrate deploy` + idempotent QA `seed.ts --environment staging` | `/health/ready` poll, Playwright `@smoke`, k6 smoke (3 VUs)                     | Expo Web deploy/artifact + `staging` EAS channel        | `cancel-in-progress: false` (`cd-api-staging`)                    |
| **`pre-production`** | Production-mirror Release Candidate gate  | `prisma migrate status` + `prisma migrate deploy` (no demo resets)      | `/health/ready` poll, Playwright `@smoke`, k6 RC load + Socket.IO WS thresholds | Expo Web deploy/artifact + `pre-production` EAS channel | `cancel-in-progress: false` (`cd-api-pre-production`)             |
| **`main`**           | Production release                        | `prisma migrate status` + `prisma migrate deploy`                       | `/health/ready` poll + Release Please SemVer                                    | `eas update:republish` / `production` channel           | `cancel-in-progress: false` (`cd-api-production`) + 5m wait timer |

## Primary Sources

1. **GitHub Actions Environments & Concurrency**
   - Deployment Environments & Protection Rules (Required Reviewers, Wait Timers, Custom Branch Policies): https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
   - Targeting Environments & Scoped Secrets: https://docs.github.com/actions/deployment/targeting-different-environments/using-environments-for-deployment
   - Serializing Deploys (`cancel-in-progress: false`): https://docs.github.com/actions/how-tos/writing-workflows/choosing-when-your-workflow-runs/control-the-concurrency-of-workflows-and-jobs
2. **Prisma Migrate & Seeding**
   - Non-interactive Production/Staging Migrations (`prisma migrate deploy`): https://www.prisma.io/docs/orm/v7/prisma-client/deployment/deploy-database-changes-with-prisma-migrate
   - Schema Drift & Uncommitted Migration Detection (`prisma migrate diff --exit-code`): https://www.prisma.io/docs/cli/v7/migrate/diff.md
   - Environment-Aware Seeding (`prisma db seed`): https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/seeding
   - Zero-Downtime Expand-and-Contract Pattern: https://www.prisma.io/docs/guides/database/data-migration
3. **Expo EAS Update & Playwright Web E2E**
   - Deployment Patterns & `eas update:republish`: https://docs.expo.dev/eas-update/deployment-patterns/
   - Runtime Versions (`"policy": "fingerprint"`): https://docs.expo.dev/eas-update/runtime-versions/
   - Static Web Export & Playwright `baseURL` / `webServer` CI Patterns: https://docs.expo.dev/tutorial/cicd/e2e-tests/ and https://playwright.dev/docs/ci
4. **Grafana k6 & NestJS Health Probes**
   - k6 Smoke & Load Thresholds (`http_req_duration`, `http_req_failed`): https://grafana.com/docs/k6/latest/using-k6/thresholds/
   - k6 WebSocket Testing (`k6/websockets`, `ws_connecting`, Socket.IO `?EIO=4&transport=websocket`): https://grafana.com/docs/k6/latest/using-k6/protocols/websockets/
   - NestJS Graceful Shutdown (`enableShutdownHooks`) & Readiness Probes: https://docs.nestjs.com/reliability/terminus
