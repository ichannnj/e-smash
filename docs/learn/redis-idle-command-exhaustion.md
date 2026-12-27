# Postmortem & Study Guide: Why Our Idle App Hit 500,000 Redis Commands (And How We Fixed It)

> Written in plain English so you can understand every piece of what happened under the hood — and explain it confidently in backend / full-stack job interviews.

---

## 1. The 30-Second Story (TL;DR)

Your Upstash Redis database hit its **500,000 monthly command limit** and used **378 MB of bandwidth** — even though it was only storing **8 KB** of data and almost nobody was using the app.

**Why?** Your backend had **3 separate BullMQ background workers** running 24/7. Even with zero users and zero jobs, each worker was silently asking Redis _"any jobs yet?"_ every **5 seconds** and _"did any job crash?"_ every **30 seconds** — firing Lua scripts that Upstash bills as **multiple commands each**.

**The analogy:** Imagine renting a hotel room (your Redis database) where you pay per knock on the door. You hired **3 security guards** (3 BullMQ workers) to guard **3 empty closets** (`match-confirm`, `court-call`, `push-notifications`). Even though the closets are empty, all 3 guards knock every 5 seconds, 24 hours a day. By the end of the week, you owe for 500,000 knocks.

**The fix:** Instead of 3 guards knocking 24/7, we now have **1 guard** who **goes to sleep** whenever there are no jobs in Redis (**0 knocks while idle**), and we **tap them on the shoulder** only when a real match actually schedules a timer or push notification.

---

## 2. The Clues That Exposed the Bug

| Metric on Upstash | Value            | What It Tells an Engineer                                                                                         |
| :---------------- | :--------------- | :---------------------------------------------------------------------------------------------------------------- |
| **Storage**       | `8 KB / 250 MB`  | We are NOT leaking data. The database is basically empty.                                                         |
| **Commands**      | `500K / 500K`    | Something is running _automatically_ in a loop without users.                                                     |
| **Bandwidth**     | `378 MB / 10 GB` | Tiny data + huge bandwidth = repeated protocol chatter, big arguments, and/or re-uploading scripts on reconnects. |

When a junior dev sees "8 KB stored, 500k commands," their instinct is often _"maybe I forgot a TTL"_ or _"maybe users are spamming an endpoint."_ When an experienced engineer sees it, they immediately check **background workers, cron jobs, health checks, and polling loops**.

---

## 3. Every Concept Explained Simply (Interview Edition)

### A. What is Redis, and why does ESmash use it?

Redis is a super-fast in-memory database. In ESmash, we don't just use it for caching — we use it for **coordination between stateless servers** ([ADR-0003](file:///home/ichannnj/orca/e-smash/docs/adr/0003-stateless-cluster-redis-fabric.md)):

1. **Distributed locks (`RedlockService`):** Prevent two players from claiming umpire or launching the same court at the exact same millisecond.
2. **Leaderboards (`ZSET` / Sorted Sets):** Track weekly wins sorted by score.
3. **Rate limiting (`RedisRateLimitGuard`):** Block spam on join/claim endpoints.
4. **Delayed background jobs (`BullMQ`):** 60-second match auto-confirm timers, 60-second Court Call timers, and offline push notifications.
5. **Cross-server real-time messaging (`@socket.io/redis-adapter`):** When you run _multiple_ API servers (pods), Redis Pub/Sub lets Server A send a WebSocket event to a player connected to Server B.

### B. Why use BullMQ instead of JavaScript's `setTimeout()`?

If you write `setTimeout(() => finalizeMatch(id), 60_000)` in Node.js:

- That timer only lives in **that server's RAM**.
- If the server restarts, crashes, or deploys 30 seconds later, **the timer is gone forever** — the match stays stuck in `PENDING_CONFIRM`.
- If you run 2 servers behind a load balancer, Server B doesn't know Server A's timer exists.

**BullMQ** saves the timer inside Redis so it survives server restarts and can be picked up by any server.

### C. What is `BZPOPMIN`? (Blocking Pop)

- `ZPOPMIN` means: _"Give me the item with the lowest score from this Sorted Set and remove it."_
- The **`B`** stands for **Blocking**: _"If the set is empty, wait here for up to `N` seconds in case something arrives instead of returning immediately."_
- BullMQ workers run `BZPOPMIN bull:<queue>:marker 5` — meaning _"wait up to 5 seconds for a new job."_
- When the app is idle, nothing arrives, so it times out every **5 seconds** and immediately asks again: **17,280 times/day per worker** (`51,840/day` for 3 workers).

### D. What is `EVALSHA` and a Lua script? (The Billing Trap!)

- Sometimes you need Redis to run **several steps together as one uninterruptible action** (atomic operation) so two servers can't step on each other's toes.
- Redis lets you run small **Lua scripts** directly on the Redis server.
- Sending the whole script text every time (`EVAL`) wastes bandwidth, so BullMQ uploads it once, gets a SHA-1 fingerprint, and runs **`EVALSHA <fingerprint>`**.
- On a **self-hosted Redis**, running these scripts on an empty queue is almost free.
- On **Upstash** (serverless/metered Redis), billing counts:
  ```text
  Billable commands = 1 (for EVALSHA) + every redis.call() executed inside the Lua script
  ```

BullMQ runs **two** Lua scripts over and over even on an empty queue:

1. **`moveToActive-11.lua`** (every 5s, right after `BZPOPMIN` times out):
   - Executes **6 internal Redis commands** (`HMGET`, `ZRANGEBYSCORE`, `RPOPLPUSH`, `ZPOPMIN`, `DEL`, `ZRANGE`).
   - Upstash cost: `1 + 6 = 7` commands per call!
2. **`moveStalledJobsToWait-9.lua`** (every 30s, checks for crashed jobs):
   - Executes **6 internal Redis commands** (`EXISTS`, `SET`, `HGET`, `XTRIM`, `SMEMBERS`, `LRANGE`).
   - Upstash cost: `1 + 6 = 7` commands per call!

### E. The Exact Math (1 Idle Server, 0 Users)

| Billing Basis                            | 1 Worker / Day | 3 Workers / Day | 3 Workers / Month | Time to Hit 500k |
| :--------------------------------------- | -------------: | --------------: | ----------------: | ---------------: |
| Conservative (1 cmd per `EVALSHA`)       |         37,440 |     **112,320** |     **3,369,600** |     **4.4 days** |
| Upstash Lua billing (`1 + 6` per script) |        158,400 |     **475,200** |    **14,256,000** |    **~25 hours** |

> **Why didn't we just increase `drainDelay` from 5s to 45s?**
> Because Upstash drops idle TCP connections after ~60s, and every `moveToActive` still costs 7 commands on Upstash. Even _one_ always-on worker polling every 45s would still burn **~491,000 commands/month while doing nothing**.

### F. Why did bandwidth hit 378 MB with only 8 KB stored?

Two reasons:

1. Every 5 seconds, `moveToActive` sends 11 full key strings + encoded arguments (~500 bytes) across the network.
2. Whenever Upstash closes an idle connection or evicts cached scripts, all 3 workers reconnect (`INFO` + handshake) and re-upload the Lua scripts (`moveToActive-11.lua` is **3.1 KB**, `moveStalledJobsToWait-9.lua` is **4.3 KB**).

### G. How `KeepAliveService` made it worse

[keep-alive.service.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/health/keep-alive.service.ts) pings Postgres and `/health/live` every 5 minutes in production to prevent free-tier hosts from sleeping. Because the server never went to sleep overnight, the 3 BullMQ workers polled Upstash 24/7. Worse, `KeepAliveService` ignored `KEEP_ALIVE_ENABLED=false` when `NODE_ENV=production`.

### H. What is the Socket.IO Redis Adapter & single-pod vs. multi-pod?

- **Single-pod (1 server):** Every user's WebSocket connects to the _same_ Node.js process. Socket.IO's built-in in-memory adapter can message anyone directly with **0 Redis commands**.
- **Multi-pod (2+ servers):** User A is on Server 1, User B is on Server 2. They _need_ Redis Pub/Sub (`@socket.io/redis-adapter`) so Server 1 can relay events to Server 2.
- Previously, we always opened 2 Redis Pub/Sub connections even on a single server. Now it's opt-in via `SOCKET_IO_REDIS_ADAPTER=true`.

### I. What do `keepAlive: 30_000` and `enableReadyCheck: false` do?

- **`keepAlive: 30_000`:** Sends tiny OS-level **TCP keep-alive packets** every 30s. Cloud firewalls/Upstash see the socket is alive and stop dropping it — at a cost of **0 Redis commands**.
- **`enableReadyCheck: false`:** Stops `ioredis` from sending an `INFO` Redis command every time it connects or reconnects.

---

## 4. How We Fixed It (Architecture: Before vs. After)

```mermaid
flowchart LR
  subgraph Before["BEFORE: 12 connections, 112k-475k idle cmds/day"]
    B1["match-confirm Worker<br/>(polling 24/7)"] --> BR[("Upstash Redis")]
    B2["court-call Worker<br/>(polling 24/7)"] --> BR
    B3["push-notifications Worker<br/>(polling 24/7)"] --> BR
    B4["RedisIoAdapter<br/>(always on)"] --> BR
  end

  subgraph After["AFTER: 3 connections (single-pod), 0 idle cmds/day"]
    A1["JobQueueService<br/>(1 queue: esmash-jobs)"] --> AR[("Upstash Redis")]
    A1 -.->|"Sleeps via worker.pause(true)<br/>when 0 jobs exist"| A1
    A2["3 lightweight delegates<br/>(match-confirm, court-call, push)"] --> A1
  end
```

### Files Changed

| File                                                                                                                     | What Changed                                                               | Why                                                                                                                                                                                                          |
| :----------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [redis-connection.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/redis/redis-connection.ts)                         | New shared config helper + optional `REDIS_DEBUG_COMMANDS=true` 60s logger | Removes 4 duplicated URL parsers, adds TCP `keepAlive: 30_000`, disables `INFO` ready-check, adds backoff on reconnect, and lets you measure commands locally.                                               |
| [job-queue.service.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/redis/job-queue.service.ts)                       | New unified BullMQ queue (`esmash-jobs`) + on-demand worker                | Replaces 3 always-on workers with 1 worker that starts paused (`autorun: false`), checks Redis once at boot for crash recovery, wakes on `enqueue()`, and calls `worker.pause(true)` once all jobs are gone. |
| [redis.service.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/redis/redis.service.ts)                               | Uses `buildRedisConnectionOptions()`                                       | Consistent Upstash-safe settings + debug hook.                                                                                                                                                               |
| [redis-io.adapter.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/redis/redis-io.adapter.ts)                         | Reuses existing `pubClient`/`subClient` for `esmash:jobs:wake`             | When multi-pod mode is on, Server A waking a job publishes a tiny wake message so Server B wakes up too (0 extra connections).                                                                               |
| [redis.module.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/redis/redis.module.ts)                                 | Exports `JobQueueService` globally                                         | Makes the single queue injectable everywhere.                                                                                                                                                                |
| [matches.confirm-queue.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/matches/matches.confirm-queue.ts)             | Thin delegate                                                              | Keeps existing API intact; zero changes needed in `MatchesService`.                                                                                                                                          |
| [court-call.queue.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/rooms/court-call.queue.ts)                         | Thin delegate                                                              | Keeps existing API intact; zero changes needed in `CourtCallService`.                                                                                                                                        |
| [push-notifications.queue.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/notifications/push-notifications.queue.ts) | Thin delegate                                                              | Keeps existing API intact; zero changes needed in `PushNotificationsService`.                                                                                                                                |
| [main.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/main.ts)                                                       | Gates `RedisIoAdapter` on `SOCKET_IO_REDIS_ADAPTER=true`                   | Saves 2 persistent Pub/Sub connections on single-pod hosting.                                                                                                                                                |
| [keep-alive.service.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/health/keep-alive.service.ts)                    | Respects `KEEP_ALIVE_ENABLED=false` in production                          | Lets you disable keep-alive if you ever want the host to sleep.                                                                                                                                              |
| [.env.example](file:///home/ichannnj/orca/e-smash/apps/api/.env.example)                                                 | Documents new env vars & `/health/live` note                               | Prevents accidentally pointing uptime monitors at `/health/ready` (which pings Redis every check).                                                                                                           |

### How `worker.pause(true)` stops the leak completely

We read BullMQ's own source code (`node_modules/bullmq/dist/cjs/classes/worker.js`) and verified that `worker.pause(true)` is a **local-only pause** (it sends **0 Redis commands**). It flips `this.paused = true`, exits the `BZPOPMIN`/`moveToActive` loop, and cancels the `stalledInterval` timer. Calling `worker.resume()` restarts both immediately.

---

## 5. The Real Concurrency Bug Our Unit Test Caught (Interview Gold!)

When you write async code with state transitions (`sleeping` ↔ `active`), **race conditions** happen easily. We wrote a unit test specifically for this scenario:

> _"What if the worker thinks the queue is empty and starts asking Redis `getJobCounts()`, and while that network request is in flight, a player finishes a match and calls `enqueue()`?"_

### What went wrong on our first draft (Deadlock!)

Originally, `tryPauseIfIdle()` held a promise lock (`transitionChain`) _while_ waiting for `await this.countPendingJobs()` (a Redis network call).
When `enqueue()` arrived mid-flight, it called `await this.wake()`, which _also_ waited on `transitionChain`.
Result: **`enqueue()` hung waiting for the idle check to finish** — and our test timed out after 5 seconds!

### How we fixed it (Optimistic Epoch Guard)

1. **Never hold a lock during network I/O.** Move `await this.countPendingJobs()` _outside_ `transitionChain`.
2. **Use a version counter (`enqueueEpoch`).** Before checking Redis, record `const epochBeforeCheck = this.enqueueEpoch`. Every `enqueue()` increments `enqueueEpoch`.
3. **Re-check inside the lock.** When `getJobCounts()` returns, acquire `transitionChain`, verify `this.enqueueEpoch === epochBeforeCheck`, and _only then_ call `worker.pause(true)`.

If a new job sneaks in while Redis is answering, the epoch doesn't match, so the worker **aborts pausing** and processes the new job immediately.

_(In interviews, mentioning "I moved network I/O outside the lock and used an optimistic version/epoch counter to avoid both deadlocks and lost wakeups" is a huge green flag.)_

---

## 6. Before vs. After Numbers

| Metric                                 |                            Before |                                  After |
| :------------------------------------- | --------------------------------: | -------------------------------------: |
| BullMQ queues / workers per pod        |     3 queues, 3 always-on workers |        **1 queue, 1 on-demand worker** |
| Persistent Redis TCP connections / pod |                            **12** | **3** (single-pod) / **5** (multi-pod) |
| Idle Redis commands / day              |             **112,320 – 475,200** |                                  **0** |
| Monthly usage (idle)                   |        **3.4M – 14.3M** (blocked) |        **< 500** (< 0.1% of Free Tier) |
| Monthly usage (50 matches/week)        |                  **3.4M – 14.3M** |        **~50,000** (~10% of Free Tier) |
| Monthly capacity on Free Tier (500k)   | **0 matches** (exhausted in days) |          **~2,000 full matches/month** |

---

## 7. Job Interview Cheat Sheet

### Your 60-Second STAR Story

- **Situation:** _"Our app hit Upstash Redis's 500k monthly command limit and 378 MB of bandwidth while storing only 8 KB of data and serving almost no traffic."_
- **Task:** _"Find out what was burning Redis commands automatically and fix it without breaking our stateless architecture (no in-memory `setTimeout` timers that vanish on restart)."_
- **Action:** _"I traced all Redis clients and inspected BullMQ's internal worker loop and Lua scripts. I found 3 separate workers polling empty queues every 5s (`BZPOPMIN` + `moveToActive`) and every 30s (`moveStalledJobsToWait`). Because Upstash bills every internal `redis.call()` inside Lua (`EVALSHA`), 3 idle workers generated 112k–475k commands/day. I consolidated them into one on-demand `JobQueueService` that stays locally paused via `worker.pause(true)` when empty, recovers pending jobs once at startup, wakes on enqueue (and via Pub/Sub in multi-pod mode), and guards against pause/enqueue races with an epoch counter. I also added TCP `keepAlive`, disabled `INFO` ready checks, and made the Socket.IO Redis adapter opt-in for single-pod deployments."_
- **Result:** _"Idle Redis commands dropped from 112k–475k/day to **0**, persistent connections dropped from 12 to 3 per pod, and the Free Tier now supports ~2,000 full matches/month instead of dying in 1–4 days."_

### 5 Common Follow-Up Questions (And Crisp Answers)

1. **"Why didn't you just use `setTimeout` instead of BullMQ?"**
   > _"Because `setTimeout` is ephemeral in-memory state — if a container restarts or crashes during a 60-second match confirmation window, that timer is lost and the match gets stuck. Keeping delayed jobs in Redis preserves durability and horizontal scalability."_
2. **"If a server crashes while a delayed job is in Redis and the new pod boots paused, isn't that job stuck forever?"**
   > _"No — in `onApplicationBootstrap()`, the worker runs a single `getJobCounts('wait', 'active', 'delayed', 'prioritized')` check. If anything survived the crash, it wakes immediately."_
3. **"How does this work when you scale to 2+ servers?"**
   > _"Set `SOCKET_IO_REDIS_ADAPTER=true`. When any pod enqueues a job, it publishes a wake signal on `esmash:jobs:wake` using the existing Socket.IO Redis adapter connection, so sibling pods wake up with zero extra connections."_
4. **"Why is `EVALSHA` more expensive on Upstash than self-hosted Redis?"**
   > _"Upstash meters both the `EVALSHA` command itself and every `redis.call()` executed inside the Lua script. BullMQ's empty-queue `moveToActive` and `moveStalledJobsToWait` scripts each make 6 internal calls, so each poll actually costs 7 billable commands."_
5. **"What's the biggest pitfall with pausing a worker on idle?"**
   > _"A race condition between checking 'is the queue empty?' and a new job arriving. I avoided both lost wakeups and deadlocks by doing the async `getJobCounts()` outside the transition lock and checking an `enqueueEpoch` counter inside the lock before calling `worker.pause(true)`."_

---

## 8. Quick Checklist Before Deploying

- [ ] Point your hosting provider's health check to **`/health/live`** (not `/health/ready`, which pings Redis on every check).
- [ ] Keep **`SOCKET_IO_REDIS_ADAPTER=false`** while running 1 API container; flip to **`true`** only when scaling to 2+ pods.
- [ ] Make sure staging/dev/local aren't sharing the same Upstash `REDIS_URL` as production.
- [ ] To prove 0 idle commands locally, run Docker Redis + Postgres and boot the API with:
  ```bash
  REDIS_DEBUG_COMMANDS=true SOCKET_IO_REDIS_ADAPTER=false BULLMQ_IDLE_SLEEP_MS=5000 pnpm --filter api start:dev
  ```
