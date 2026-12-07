# ESmash Interview Prep Resources

## Knowledge

- [Redis Docs: Distributed Locks with Redis](https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/)
  Primary reference for atomic `SET key value NX PX ttl` acquisition and Lua `GET` + `DEL` check-and-delete safety. Use for: Lesson 0004 (Umpire locks & Redlock).
- [Martin Kleppmann: "How to do distributed locking"](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html)
  Canonical deep dive into GC pauses, expired leases, and why fencing tokens / server-side sequence checks prevent split-brain writes. Use for: Lesson 0004 ("What if an interviewer asks about lock expiry?").
- [Redis Docs: Sorted Sets (ZSET)](https://redis.io/docs/latest/develop/data-types/sorted-sets/)
  Covers `ZINCRBY` ($\mathcal{O}(\log N)$) and `ZREVRANGE` ($\mathcal{O}(\log N + M)$) for live leaderboards without SQL `ORDER BY` bottlenecks. Use for: Lesson 0005.
- [BullMQ Docs: Delayed Jobs](https://docs.bullmq.io/guide/jobs/delayed)
  Explains how Redis-backed delayed jobs survive server restarts and move from `delayed` to `waiting` for `Worker` execution. Use for: Lesson 0004.
- [NestJS Docs: Guards (`CanActivate`)](https://docs.nestjs.com/guards)
  Explains request lifecycle guards and `ExecutionContext` for stateless authentication before controllers run. Use for: Lesson 0001.
- [Prisma Docs: Interactive Transactions (`$transaction`)](https://www.prisma.io/docs/orm/prisma-client/queries/transactions#interactive-transactions)
  Documents interactive read-check-write atomic blocks (`tx`) and why network calls must stay outside DB transactions. Use for: Lessons 0003, 0004, and 0005.
- [ESmash Repo: `GLOSSARY.md` & `docs/adr/`](file:///home/ichannnj/orca/e-smash/GLOSSARY.md)
  Repository's own ubiquitous vocabulary and Architecture Decision Records (`0002` write boundary, `0003` stateless Redis fabric). Use for: Every lesson & interview prep sheet.

## Wisdom (Communities)

- [System Design Interview / High Scalability Community Discussions (r/ExperiencedDevs)](https://www.reddit.com/r/ExperiencedDevs/)
  High-signal engineering discussions on tradeoffs like "Redis vs Postgres", monotonic sequence numbers, and surviving live system design interviews. Use for: Practicing explaining tradeoffs like a working engineer.
- Interactive Mock Interviews with this AI Teacher
  Ask the agent to play a skeptical Senior Backend Engineer interviewer and grill you on any lesson topic.

## Gaps

- Add an Expo / React Native + Socket.IO client reconnection guide once Phase 1 Mobile UI tickets begin.
