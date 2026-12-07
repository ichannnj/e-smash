---
name: esmash-realtime-locking
description: >-
  Concurrency, distributed locking, Socket.IO Redis adapter, and BullMQ job patterns for ESmash's stateless NestJS cluster. Use when implementing or reviewing court launches, umpire locks, live scoring, or confirmation timers.
---

# ESmash Realtime & Distributed Locking

## Core Rules

1. **Zero In-Memory Durable State:** Never store match timers (`setTimeout`), court locks, or room state in Node.js memory. Every NestJS pod must be disposable.
2. **Cross-Pod Broadcasts:** Emit room and match events through `@socket.io/redis-adapter` using canonical rooms `room:{roomId}` and `match:{matchId}`.
3. **Atomic Mutexes with Fencing Tokens:**
   - Court launch: `lock:court:{courtId}`
   - Umpire claim: `lock:umpire:{matchId}`
   - Acquire with `SET key token NX PX ttlMs`. Release with an atomic Lua CAS script (`if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`).
4. **Idempotent Scoring (`ScoreEvent.sequence`):** Require `expectedSequence` on `match:score_point` and `match:undo_point`, rejecting stale/duplicate taps cleanly inside the transaction.
5. **BullMQ Delayed Jobs:** Schedule the 60-second `PENDING_CONFIRM` auto-finalization as a BullMQ delayed job keyed deterministically by `matchId` so it survives pod restarts and cancels cleanly on early confirmation or dispute.
