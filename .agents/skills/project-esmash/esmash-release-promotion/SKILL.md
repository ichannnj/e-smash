---
name: esmash-release-promotion
description: >-
  Standard operating procedure for ESmash's 4-branch promotion pipeline (dev, staging, pre-production, main), hotfix back-merges, and Release Please SemVer releases. Use when promoting code between environments, cutting a release, or handling a production hotfix.
---

# ESmash Release & Branch Promotion

## Branch Promotion Matrix

- **Feature work** (`feat/*`, `fix/*`, `chore/*`, `docs/*`, `refactor/*`, `test/*`, `ci/*`) branches from `dev` and squash-merges into `dev`.
- **Sequential promotions** use Merge Commits via Pull Requests:
  1. `dev` -> `staging`
  2. `staging` -> `pre-production`
  3. `pre-production` -> `main`

## Promoting Between Environments

1. Verify target branch is clean and previous environment CI/CD checks are green.
2. Open a Promotion PR (`gh pr create --base <target> --head <source> --title "chore(release): promote <source> to <target>"`).
3. Confirm `branch-guard` and all CI checks pass, then merge with a **merge commit** (`gh pr merge --merge`).

## Urgent Production Hotfix (`hotfix/*`)

1. Branch off `main`: `git checkout main && git pull && git checkout -b hotfix/<issue>-<slug>`.
2. Implement with `/tdd`, verify locally, and open PR targeting `main`.
3. After merging to `main`, open back-merge PRs sequentially:
   - `main` -> `pre-production`
   - `pre-production` -> `staging`
   - `staging` -> `dev`
