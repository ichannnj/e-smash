## Target & Linked Issue

- **Target Branch Check:**
  - [ ] Feature / Fix / Chore PR targeting `dev`
  - [ ] Promotion PR (`dev` -> `staging`, `staging` -> `pre-production`, `pre-production` -> `main`)
  - [ ] Urgent Hotfix PR (`hotfix/*` -> `main`, with back-merge plan)
- **Linked Issue:** Closes #

---

## Summary

<!-- Smallest visual, diagram, or concise trace explaining what changed and why -->

---

## Before & After Verification

- **Commands Run:**
  - [ ] `pnpm turbo lint typecheck test build`
  - [ ] `pnpm --filter api exec prisma validate`
  - [ ] `pnpm --filter api test:e2e` (if API / DB / Redis touched)
- **Evidence:**

---

## Merge Danger & Blast Radius

- **Door Type:** `Two-way door (easily reversible)` / `One-way door (migration, contract, or lock change)`
- **Migrations / Redis Keys / Env Vars Changed:** None / List details
