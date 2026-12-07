# Domain Docs

How engineering skills consume ESmash's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root (`GLOSSARY.md`).
- **`docs/adr/`**: read ADRs touching the area you are about to work in.

## File structure

Single-context repo:

```text
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-environment-branching-promotion.md
│   ├── 0002-nestjs-prisma-api-boundary.md
│   └── 0003-stateless-cluster-redis-fabric.md
├── apps/
└── packages/
```

## Use the glossary's vocabulary

When naming a domain concept (in an issue title, refactor proposal, hypothesis, or test name), use the term defined in `GLOSSARY.md`.

## Flag ADR conflicts

If a proposal contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0002 (NestJS + Prisma API Boundary), worth reopening because…_
