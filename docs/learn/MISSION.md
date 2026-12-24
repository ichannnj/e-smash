# Mission: Explaining ESmash's Backend Architecture in Job Interviews

## Why

Walk into any backend or full-stack job interview and explain everything built in ESmash Phase 1 (Issues `#2`–`#6`) with real understanding—not memorized buzzwords. Even starting from a "vibe coder" background, be able to explain _why_ each architecture choice exists, _what breaks_ without it, and _how_ the pieces fit together under real-world traffic and race conditions.

## Success looks like

- Deliver a crisp 60-second elevator pitch for ESmash covering Expo/NestJS, PostgreSQL/Prisma, Redis, BullMQ, and Socket.IO.
- Answer deep follow-up questions from scratch without peeking:
  - Why NestJS owns every database write instead of letting the mobile app write directly to Supabase.
  - How `MinHeap` + bounded `k = 8` 2v2 matchmaking avoids combinatorial explosion while staying fair.
  - Why umpire locks use Redis `SET NX PX` + Lua CAS instead of a regular database boolean flag.
  - How monotonic `expectedSequence` + append-only `ScoreEvent` replay stops double-taps and makes cross-set Undo exact.
  - Why the 60-second confirmation timer uses BullMQ delayed jobs instead of `setTimeout`.
  - Why live leaderboards use Redis `ZSET` while ratings and `HeadToHead` rivalry live in Postgres transactions.
- Score 100% on every lesson's retrieval quiz and pass a mock Q&A drill with the agent.

## Constraints

- Explain every concept from first principles using plain-English analogies ("what goes wrong in real life?") before introducing the interview terminology.
- Keep each lesson short (~5 minutes) so working memory stays focused on one core system per lesson.
- Ground every claim strictly in the real files, symbols, and verified tests in this repository.

## Out of scope

- Mobile/Web Expo UI & NativeWind screens (not yet built in Phase 1).
- Future Phase 2/3 features (Glicko-2 RD decay tuning, tournament brackets, offline SQLite queue) not yet implemented in code.
