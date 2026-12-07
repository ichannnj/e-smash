# ADR-0003: Stateless API Cluster with Shared Redis Fabric

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

ESmash is engineered for horizontal scalability across $N$ NestJS + Fastify pods behind an L7 load balancer, supporting real-time courtside scoring and delayed match confirmation timers.

## Decision

1. Zero durable room, queue, lock, or timer state is stored in Node.js process memory (`setTimeout`, in-memory maps).
2. All cross-pod realtime broadcasts flow through `@socket.io/redis-adapter` (Redis Pub/Sub).
3. Mutual exclusion for court launches (`lock:court:{courtId}`) and umpire claims (`lock:umpire:{matchId}`) uses Redis `SET NX PX` with monotonic fencing tokens and atomic Lua CAS release scripts.
4. Delayed 60-second `PENDING_CONFIRM` finalization and async jobs run on BullMQ workers backed by Redis.

## Consequences

- Any API pod can drain (`SIGTERM`) or crash without losing active confirmation timers, locks, or cross-pod WebSocket delivery.
- Integration tests must verify behavior against real Redis and PostgreSQL instances.
