# ADR-0002: NestJS + Prisma Exclusive Write Boundary

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

ESmash uses Supabase Auth and Supabase PostgreSQL, while requiring strict server-side invariants for matchmaking fairness, Glicko-2/ELO updates, monotonic `ScoreEvent.sequence` enforcement, and atomic `HeadToHead` materialization.

## Decision

1. Mobile and web clients authenticate via Supabase Auth JWTs, verified statelessly by a NestJS JWT guard.
2. Clients **never** mutate PostgreSQL directly via Supabase PostgREST. All writes route through NestJS REST endpoints or Socket.IO gateway handlers backed by Prisma transactions.
3. Prisma uses pooled connections (`DATABASE_URL` / PgBouncer) for runtime queries and `DIRECT_URL` for schema migrations.

## Consequences

- Eliminates client-side rating tampering, race conditions on court/umpire locks, and split-brain state between database writes and WebSocket broadcasts.
- Centralizes domain validation and Zod/DTO contracts in `apps/api` and `packages/shared`.
