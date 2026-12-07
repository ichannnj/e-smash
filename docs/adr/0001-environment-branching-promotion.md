# ADR-0001: Four-Tier Environment Branching and Promotion Model

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

ESmash requires a disciplined promotion pipeline separating daily feature integration, QA validation, release-candidate load testing, and production stability. Additionally, the repository is currently private on GitHub, where native Rulesets/Branch Protection may not be enforced on Free plans.

## Decision

1. Maintain four long-lived environment branches:
   - `dev` — Active integration branch (feature PRs squash-merge here).
   - `staging` — QA and cross-service integration environment.
   - `pre-production` — Release candidate and k6 load-test environment.
   - `main` — Production release branch (GitHub default branch, SemVer tagged via Release Please).
2. Allow feature work (`feat/*`, `fix/*`, `chore/*`, `docs/*`, `refactor/*`, `test/*`, `ci/*`) to merge **only** into `dev`.
3. Promote changes sequentially (`dev` → `staging` → `pre-production` → `main`) via Promotion PRs using merge commits.
4. Handle urgent production defects via `hotfix/*` branched from `main`, merged to `main`, and back-merged down (`main` → `pre-production` → `staging` → `dev`).
5. Enforce this matrix unconditionally via a GitHub Actions `branch-guard` job and local `.husky/pre-push` guards, in addition to attempting native GitHub Rulesets where supported.

## Consequences

- Zero direct feature merges bypass `dev` or `staging`, even on GitHub Free private repositories.
- Every production release on `main` has a deterministic commit trail, SemVer tag, and matching container/EAS build.
