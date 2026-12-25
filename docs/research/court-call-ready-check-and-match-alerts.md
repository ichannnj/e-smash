# Research & Technical Design: Court Call ("Lock In"), Match Near-End Reminders, and Match Finished Alerts

**Date:** 2026-12-26  
**Scope:** Primary-source investigation of cross-platform alerting (`expo-notifications`, `expo-audio`, `expo-haptics`, Web Notification & Web Audio APIs, React Native `AppState` & `Modal`), stateless Socket.IO v4 + Redis + BullMQ cluster architecture (per [ADR-0003](file:///home/ichannnj/orca/e-smash/docs/adr/0003-stateless-cluster-redis-fabric.md)), and BWF match-end heuristics (`packages/shared/src/bwf/`) for ESmash (`apps/mobile/` & `apps/api/`).

---

## Executive Summary

Implementing **Court Call / Ready-Check ("Lock In")**, **"Game About to End" Reminders**, and **"Game Finished" Popups** across iOS, Android, and Web in ESmash's current architecture reveals six critical technical constraints and design decisions:

1. **Primary Transport Must Be Socket.IO + Local Notifications (Not Expo Push API Only):** In Expo SDK 52 (`~52.0.38`), `expo-notifications` **local notifications** (`scheduleNotificationAsync({ trigger: null })`) work in Expo Go on both iOS and Android, whereas **remote push notifications** were deprecated in Expo Go for Android in SDK 52 and **completely removed from Expo Go on Android in SDK 53** (requiring EAS development builds + FCM v1 / APNs credentials). Furthermore, `expo-notifications` does not support Web Push/FCM/APNs. Therefore, active-session alerting must rely on **Socket.IO + `AppState` routing** (in-app `<Modal>` / banner when `'active'`, local notification when backgrounded on native, Browser `Notification` when hidden on Web), treating remote Expo Push as an optional Phase 2 enhancement for killed-app native delivery.
2. **Web Audio & Web Notifications Require User-Gesture Unlock & iOS PWA Guardrails:** Chrome and Safari block `AudioContext` playback (`state === 'suspended'`) and `Notification.requestPermission()` unless triggered inside a trusted user gesture (`click`, `touchend`, `keydown`). On iOS/iPadOS 16.4+, the Web `Notification` API is **not exposed in regular Safari tabs at all**—only in Home Screen standalone PWAs. Additionally, `expo-av` is **deprecated in Expo SDK 52** in favor of `expo-audio` (`useAudioPlayer` / `createAudioPlayer`).
3. **Stateless Cluster Wiring Is Incomplete in `apps/api/`:** Direct inspection shows `@socket.io/redis-adapter` is not yet installed in [apps/api/package.json](file:///home/ichannnj/orca/e-smash/apps/api/package.json), [apps/api/src/main.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/main.ts) does not register a custom `RedisIoAdapter`, and [RoomsGateway](file:///home/ichannnj/orca/e-smash/apps/api/src/rooms/rooms.gateway.ts#L31-L76) only authenticates `PRIVATE` rooms during `room:join` without joining user-targeted `user:{userId}` rooms. Multi-pod Court Call and match alerts require `RedisIoAdapter` + `user:{userId}` rooms + authoritative DB snapshot recovery on reconnect (because `@socket.io/redis-adapter` Pub/Sub does not persist missed packets across pod restarts).
4. **Mobile Socket Lifecycle Currently Disconnects Outside Room Lobby:** [roomSocket.ts](file:///home/ichannnj/orca/e-smash/apps/mobile/src/sockets/roomSocket.ts#L10-L43) connects on `RoomLobbyScreen` mount and calls `disconnectRoomSocket()` on unmount (`room/[id]/index.tsx` L50–53). Players viewing `match/[id]/index.tsx` (which currently polls HTTP every `2500ms`) or other tabs miss room-level alerts unless the socket stays connected at the session/room-membership level.
5. **BullMQ Delayed-Job Cancellation Race & Court Mutexes:** Cancelling a BullMQ Court Call countdown (`queue.remove(jobId)`) can race with worker promotion from `delayed` to `active` (active jobs cannot be `remove()`d). Every Court Call timer job must use versioned deterministic `jobId`s (`court-call-{matchId}-{attempt}`) and perform **idempotent conditional transitions** inside `prisma.$transaction`, paired with `lock:court:{courtId}` via [RedlockService](file:///home/ichannnj/orca/e-smash/apps/api/src/redis/redlock.service.ts#L22-L40) to prevent double-booking courts or racing with QM force-launch/cancel.
6. **Undo-Safe, Deuce-Safe BWF Near-End Predicate:** Reusing [engine.ts](file:///home/ichannnj/orca/e-smash/packages/shared/src/bwf/engine.ts#L27-L110) (`BWF_RULES`: `SINGLE_SET_21`, `SINGLE_SET_30`, `BWF_BEST_OF_3`) supports an exact **Match Point** check (`applyScorePoint` transitioning to `PENDING_CONFIRM`) plus a configurable **Near-End** threshold (3 points from winning in a clinching set, e.g., `18+` in 21-point formats and `27+` in 30-point format). Stamping a persisted guard column on `Match` inside `scorePoint`'s transaction prevents duplicate reminders during `20–20`→`29–29` deuce swings or `undoPoint` sequences.

---

## 1. Cross-Platform Alerting & Notifications (iOS, Android, Web)

### 1.1 `expo-notifications` in Expo SDK 52 (`~52.0.38`)

| Capability                                                                 | iOS (Native)                          | Android (Native)                                            | Web (`react-native-web`)               | Primary-Source Constraint                                                                                                               |
| :------------------------------------------------------------------------- | :------------------------------------ | :---------------------------------------------------------- | :------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- |
| **Local Notifications** (`scheduleNotificationAsync` with `trigger: null`) | Supported (Dev/Prod & Expo Go)        | Supported (Dev/Prod & Expo Go)                              | Unsupported / No-op for native banners | Fires immediately when `trigger: null`; requires Android channel (`setNotificationChannelAsync`) for priority/sound.                    |
| **Remote Push** (Expo Push API → APNs / FCM v1)                            | Supported (Expo Go & Dev/Prod builds) | **Deprecated in SDK 52 Expo Go; removed in SDK 53 Expo Go** | Unsupported via `expo-notifications`   | Requires EAS Dev/Prod build + FCM v1 credentials on Android; requires `ServiceWorker` + `PushManager` on Web.                           |
| **Foreground Presentation** (`setNotificationHandler`)                     | Supported                             | Supported                                                   | Unsupported                            | `shouldShowAlert` is deprecated in favor of `shouldShowBanner` and `shouldShowList`.                                                    |
| **Action Buttons** (`setNotificationCategoryAsync`)                        | Supported                             | Supported                                                   | Unsupported                            | Register category ID (e.g. `"COURT_CALL"`) with actions (`opensAppToForeground`), handle via `addNotificationResponseReceivedListener`. |

**Primary-Source Findings ([Expo Notifications SDK 52](https://docs.expo.dev/versions/v52.0.0/sdk/notifications/), [Expo SDK 53 Changelog / Expo Go Push Notice](https://docs.expo.dev/push-notifications/overview/)):**

- **Foreground Handler (`setNotificationHandler`):** Without an explicit handler, foreground notifications may be suppressed. In SDK 52+, `shouldShowAlert` is deprecated in favor of granular `shouldShowBanner` and `shouldShowList` flags:
  ```ts
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  ```
- **Android Notification Channels:** Android 8.0+ requires explicit channels via `Notifications.setNotificationChannelAsync("court-call", { name: "Court Calls", importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 250, 250, 250], sound: "default" })`; otherwise notifications fall back to the low-visibility `"Miscellaneous"` channel.
- **Interactive Categories (`setNotificationCategoryAsync`):** Registering `"COURT_CALL"` with a `"LOCK_IN"` action button allows backgrounded native users to tap **Lock In** directly from the notification shade (`addNotificationResponseReceivedListener`).
  - _Practical caveat:_ Setting `options: { opensAppToForeground: false }` on `"LOCK_IN"` relies on JS/background execution completing an authenticated HTTP `POST` while the OS limits background CPU time; setting `opensAppToForeground: true` (opening directly to the room/court-call sheet) is significantly more reliable across iOS background suspension and Android Doze/force-stop limits.
- **Expo Go vs. Development Builds:** Because ESmash is currently on Expo SDK `~52.0.38` ([apps/mobile/package.json](file:///home/ichannnj/orca/e-smash/apps/mobile/package.json#L21)) and local testing may use Expo Go, **local notifications triggered from the live Socket.IO client** work reliably across Expo Go and dev builds without FCM/APNs setup. Remote Expo Push (`POST https://exp.host/--/api/v2/push/send`) should be layered as an **optional fallback** only when a user has no active socket connection and holds a valid native push token from a development/production build.

---

### 1.2 Audio Playback (`expo-audio` vs `expo-av`, Web Audio API) & Haptics

- **Audio Package Choice in SDK 52 ([Expo Audio SDK 52](https://docs.expo.dev/versions/v52.0.0/sdk/audio/)):**
  - `expo-av` is **deprecated** starting in Expo SDK 52; `expo-audio` is the replacement (`useAudioPlayer(source)` for React components with automatic unmount cleanup, or `createAudioPlayer(source)` for global/service singletons, which **must** call `player.release()` to avoid native media session leaks).
  - `expo-audio` supports iOS, Android, and Web (`HTML5` / Web Audio primitives). Neither `expo-audio` nor `expo-haptics` is currently installed in [apps/mobile/package.json](file:///home/ichannnj/orca/e-smash/apps/mobile/package.json#L13-L42).
- **Web Audio Autoplay & User-Gesture Unlock ([MDN Web Audio Autoplay Guide](https://developer.mozilla.org/en-US/docs/Web/Media/Autoplay_guide)):**
  - Browsers initialize `AudioContext` in `state === "suspended"` if created outside a user gesture; any sound scheduled while suspended is silently dropped.
  - **Pattern for ESmash Web:** Lazily create a singleton `AudioContext` (or prime a tiny chime) and call `await audioContext.resume()` inside user-interaction handlers (such as joining a room, tapping **"Enable Court Sound"**, or toggling queue status). On Web, synthesizing a crisp two-tone chime via `OscillatorNode` + `GainNode` avoids network asset fetch delays, while native can play a bundled local `.wav`/`.mp3` chime via `expo-audio`.
  - **Silent Failure Handling:** Always wrap `audioContext.resume()`, oscillator playback, and `player.play()` in `try { ... } catch {}` so muted tabs, browser policy rejections, or missing audio devices never break Court Call or Match Finished state transitions.
- **Cross-Platform Haptics ([Expo Haptics SDK 52](https://docs.expo.dev/versions/v52.0.0/sdk/haptics/)):**
  - `expo-haptics` drives the iOS Taptic Engine, Android `Vibrator`, and Web Vibration API (`navigator.vibrate`).
  - On Web, `navigator.vibrate` requires user interaction in modern browsers and silently no-ops on desktop browsers or iOS Safari (which does not support the Web Vibration API). Wrap calls in a non-throwing helper:
    - Court Call ("Lock In"): `Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)`
    - Lock-In Confirmed / Match Finished: `Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)`
    - Game About to End (if `ON_DECK`): `Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)`

---

### 1.3 Web Notification API & Safari iOS Caveats

Per [MDN Notifications API](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API/Using_the_Notifications_API) and [WebKit Web Push on iOS/iPadOS 16.4+](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/):

1. **Strict Gesture Gate:** Calling `Notification.requestPermission()` on page load is blocked/auto-denied by modern browsers; it must be triggered from an explicit button press (e.g., _"Enable Browser Court Alerts"_ in Room Lobby / Profile).
2. **iOS Safari Home Screen Requirement:** In regular Safari tabs on iOS/iPadOS, `window.Notification` is **undefined**. Web Notifications and Push only exist when the site has a Web App Manifest (`display: "standalone"` or `"fullscreen"`) **and** the user has added ESmash to their Home Screen.
3. **Graceful Degradation:** Guard with `typeof window !== "undefined" && "Notification" in window`, fire `new Notification(title, { body, tag: matchId })` only when `Notification.permission === "granted"` and `document.visibilityState !== "visible"`, and fall back to updating `document.title` (e.g. `"🔔 Court 1 Ready — ESmash"`) + chime when `Notification` is unavailable or denied.

---

### 1.4 `AppState` Foreground/Background Detection vs. In-App `Modal` / Banner

Per [React Native `AppState` (0.76)](https://reactnative.dev/docs/0.76/appstate) and [React Native for Web `AppState`](https://necolas.github.io/react-native-web/docs/app-state/):

- **Behavior:** `AppState.currentState` tracks `'active'`, `'background'`, and (on iOS) `'inactive'` (incoming call, control center, app switcher). On Web, `react-native-web` maps `document.visibilityState === 'visible'` to `'active'` and `'hidden'` to `'background'` via `visibilitychange`.
- **Modals vs. `AppState`:** Presenting a React Native `<Modal>` does **not** alter `AppState.currentState`—the app remains `'active'`.
- **Alert Presentation Routing Matrix:**

| Event                      | User Role                                  | `AppState === 'active'` (Foreground)                                                                                           | `AppState !== 'active'` (Backgrounded / Tab Hidden)                                                                                                           |
| :------------------------- | :----------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Court Call ("Lock In")** | Assigned Player (`UP_NEXT` → `COURT_CALL`) | **Interactive `<Modal>`** (court label, opponents/partner, live countdown, **Lock In** CTA) + chime + haptic                   | **Local Notification** (`trigger: null`, `categoryIdentifier: "COURT_CALL"`) on native / **Web `Notification`** (`tag: "call-" + matchId`) + chime if allowed |
| **Court Call**             | Other Room Players / QM                    | Non-blocking **Room Banner / Court Card badge** showing `n/4 Locked In` + countdown                                            | No alert (avoids alert fatigue)                                                                                                                               |
| **Game About to End**      | `ON_DECK` / `UP_NEXT` Players              | **Non-blocking Top Banner / Toast** (_"Court 1 nearing finish — get ready"_) + light chime/haptic                              | **Local Notification** / **Web `Notification`** (_"You're up next on Court 1 soon"_)                                                                          |
| **Game About to End**      | Active Umpire / Court Players              | Subtle scoreboard badge only (never block `+1 Point` taps with a modal!)                                                       | None                                                                                                                                                          |
| **Game Finished**          | Match Players (`COMPLETED`)                | **Interactive Summary `<Modal>`** (winner, set scores, ELO/rating delta, **Back to Lobby / Queue** CTA) + success chime/haptic | **Local Notification** / **Web `Notification`** with final score & rating delta; tapping opens match/room                                                     |
| **Game Finished**          | Spectators on `match/[id]`                 | Non-modal final scoreboard banner + **Return to Room** CTA                                                                     | None                                                                                                                                                          |

---

## 2. Real-Time Socket.IO v4 & Stateless Cluster Architecture

### 2.1 Current Codebase Gaps vs. [ADR-0003](file:///home/ichannnj/orca/e-smash/docs/adr/0003-stateless-cluster-redis-fabric.md)

Direct inspection of `apps/api/` and `apps/mobile/` reveals specific gaps between ADR-0003 and the current implementation:

1. **Missing `@socket.io/redis-adapter`:** [apps/api/package.json](file:///home/ichannnj/orca/e-smash/apps/api/package.json#L19-L34) has `socket.io` (`^4.8.4`) and `ioredis` (`^5.6.0`), but `@socket.io/redis-adapter` is not installed and [apps/api/src/main.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/main.ts#L5-L20) does not call `app.useWebSocketAdapter(...)`. Multi-pod broadcasts currently stay isolated to the emitting pod.
2. **Unauthenticated Public Connections & No `user:{userId}` Rooms:** [RoomsGateway.handleJoinRoom](file:///home/ichannnj/orca/e-smash/apps/api/src/rooms/rooms.gateway.ts#L31-L76) only verifies the JWT when `room.visibility === RoomVisibility.PRIVATE`. Public room sockets never resolve `user.id` or join a `user:{userId}` room, making targeted per-player Court Call or rating-delta alerts impossible without broadcasting private user data to the entire room.
3. **No `lock:court:{courtId}` in `launchMatchOnCourt`:** [RoomCourtService.launchMatchOnCourt](file:///home/ichannnj/orca/e-smash/apps/api/src/rooms/room-court.service.ts#L24-L73) runs a Prisma transaction without acquiring `lock:court:{courtId}` via [RedlockService](file:///home/ichannnj/orca/e-smash/apps/api/src/redis/redlock.service.ts#L22-L40), and transitions `UP_NEXT` directly to `LIVE` with no `COURT_CALL` phase.
4. **Live Scoreboard Polling & Short-Lived Mobile Socket:** [LiveScoreboardScreen](file:///home/ichannnj/orca/e-smash/apps/mobile/app/match/[id]/index.tsx#L31-L36) polls `GET /matches/:id` every `2500ms` instead of subscribing to Socket.IO events, while [roomSocket.ts](file:///home/ichannnj/orca/e-smash/apps/mobile/src/sockets/roomSocket.ts#L10-L43) tears down the socket as soon as the user navigates away from `RoomLobbyScreen`.

---

### 2.2 NestJS + Fastify + `@socket.io/redis-adapter` Integration

Per [NestJS WebSocket Adapters Docs](https://docs.nestjs.com/websockets/adapter), [NestJS Fastify Docs](https://docs.nestjs.com/techniques/fastify), and [Socket.IO Redis Adapter v4 Docs](https://socket.io/docs/v4/redis-adapter/):

- **Adapter Wiring (`RedisIoAdapter extends IoAdapter`):**
  - `FastifyAdapter` handles HTTP routes and `@fastify/cors` (`app.enableCors()` in [main.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/main.ts#L10-L14)), whereas Nest's `IoAdapter` (`@nestjs/platform-socket.io`) manages the Socket.IO server attached to the underlying Node HTTP server.
  - HTTP `app.enableCors()` does **not** automatically configure Socket.IO handshake/polling CORS—CORS must remain explicitly set in `@WebSocketGateway({ cors: ... })` or `RedisIoAdapter.createIOServer`.
  - Create two dedicated `ioredis` clients (`pubClient` and `subClient = pubClient.duplicate()`, preserving `family: 0` and TLS handling as in [MatchesConfirmQueue](file:///home/ichannnj/orca/e-smash/apps/api/src/matches/matches.confirm-queue.ts#L10-L20) and [RedisService](file:///home/ichannnj/orca/e-smash/apps/api/src/redis/redis.service.ts#L10-L15)), pass `createAdapter(pubClient, subClient)`, and register `app.useWebSocketAdapter(redisIoAdapter)` in `main.ts`. Also close `pubClient`/`subClient` on shutdown (`OnModuleDestroy`).
  - **Sharded Adapter Caveat:** Socket.IO's `createShardedAdapter` (Redis 7.0+ sharded Pub/Sub) is **incompatible with `ioredis` in Redis Cluster mode**; stick to `createAdapter(pubClient, subClient)` with `ioredis` unless switching the adapter client to `node-redis` on Redis Cluster.
  - **Load Balancer Sticky Sessions:** Because [roomSocket.ts](file:///home/ichannnj/orca/e-smash/apps/mobile/src/sockets/roomSocket.ts#L15) configures `transports: ["websocket", "polling"]`, multi-pod deployments behind an L7 load balancer **must** enable sticky sessions for HTTP long-polling handshakes, or standardize clients on `transports: ["websocket"]` where supported.

---

### 2.3 Socket.IO Room Topology, Handshake Auth & Reconnection Recovery

- **Handshake Auth (`handleConnection` / `io.use`):**
  - Extract Bearer token from `socket.handshake.auth?.token` or `socket.handshake.headers?.authorization`, verify via `SupabaseTokenVerifier`, resolve Prisma `User.id`, attach `socket.data.userId = user.id`, and immediately `await socket.join(\`user:${user.id}\`)`.
  - Note: [roomSocket.ts](file:///home/ichannnj/orca/e-smash/apps/mobile/src/sockets/roomSocket.ts#L45-L53) already reconnects when `setRoomSocketToken` updates the token, so authenticated sockets will seamlessly re-join `user:{userId}` on token refresh.
- **Room Topology:**
  - `user:{userId}` — Private, user-scoped alerts:
    - `court:call` (when player is called to a court, regardless of whether they are currently viewing `room/[id]`, `Home`, or `Stats`).
    - `match:near_end` (personal notification if user is `ON_DECK` in an upcoming match).
    - `match:finished` (personalized rating delta `ratingBefore` / `ratingAfter` / `ratingDelta`).
  - `room:{roomId}` — Room-wide state (`room:snapshot`, `court:call_updated`, `match:near_end`, `match:finished`) authorized in `room:join` (membership check required for `PRIVATE` rooms).
  - `match:{matchId}` — High-frequency live scoreboard updates (`match:score_updated`) for spectators/umpire on `match/[id]/index.tsx` (eliminating the `2500ms` HTTP polling loop).
  - **Guest Players (`userId === null`):** [schema.prisma](file:///home/ichannnj/orca/e-smash/apps/api/prisma/schema.prisma#L171-L173) allows guest `RoomParticipant` rows without a `User` account. Guests cannot receive `user:{userId}` socket alerts; `room:{roomId}` broadcasts cover shared/QM screens, and the QM must be able to mark a guest slot as "Locked In" (or auto-ready guests on Court Call).
- **Reconnection & Missed-Event Recovery ([Socket.IO Connection State Recovery](https://socket.io/docs/v4/connection-state-recovery)):**
  - Socket.IO's built-in `connectionStateRecovery` buffers missed packets **in pod memory** when paired with `@socket.io/redis-adapter` (Pub/Sub). If a client disconnects during a pod crash or rolling deploy (or stays backgrounded on iOS longer than `maxDisconnectionDuration`), `socket.recovered` is `false`.
  - **Authoritative Snapshot Recovery Pattern:** Persist all alertable states in PostgreSQL (`Match.status = COURT_CALL`, `callDeadline`, `MatchPlayer.lockedInAt`, `Match.status = COMPLETED` + recent `completedAt`). Whenever the mobile/web client:
    1. Fires Socket.IO `"connect"` (initial or reconnect),
    2. Transitions `AppState` back to `'active'`, or
    3. Receives `room:snapshot`,
       it re-emits `room:join` and reconciles UI modals directly from the authoritative snapshot/query (e.g., if an active `COURT_CALL` match includes `myParticipantId` with `lockedInAt === null`, open the Lock-In modal immediately; if a match the user just played transitioned to `COMPLETED` while backgrounded and hasn't been acknowledged locally, display the Game Finished popup).

---

### 2.4 BullMQ Delayed Jobs & Concurrency / Race Conditions

**BullMQ Delayed Jobs ([BullMQ Delayed Jobs & Removal Docs](https://docs.bullmq.io/guide/jobs/delayed), [BullMQ `jobId` Uniqueness](https://docs.bullmq.io/guide/jobs/job-ids)):**

- ESmash already uses BullMQ (`^6.7.12`) in [MatchesConfirmQueue](file:///home/ichannnj/orca/e-smash/apps/api/src/matches/matches.confirm-queue.ts#L22-L89) with `jobId: \`confirm-${matchId}\``, `delay: 60_000`, `removeOnComplete: true`, `removeOnFail: true`.
- **Two Critical Pitfalls for Court Call Timers (e.g., 45s–60s Ready-Check):**
  1. **Cancellation vs. Promotion Race Condition:** When the last player locks in (or QM force-launches/cancels) right as BullMQ promotes a delayed job into `waiting`/`active`, `job.remove()` / `queue.remove(jobId)` fails because **active jobs cannot be removed**. Always wrap removal in `try/catch` (checking `job.getState()` or ignoring active-job removal errors) **and** make the worker processor idempotent against PostgreSQL state.
  2. **`jobId` Collision on Re-Call:** If a Court Call times out (returning match to `UP_NEXT`) and the QM re-calls the same match onto a court before the prior job finishes cleaning up, reusing `court-call-${matchId}` causes BullMQ to silently drop the new job as a duplicate. **Include a monotonic `callAttempt` counter** (`jobId: \`court-call-${matchId}-${callAttempt}\``) and pass `{ matchId, callAttempt }` in job payload.

**Atomic State Machine & Concurrency Rules (Prisma + Redlock):**

1. **Calling a Match to a Court (`UP_NEXT` → `COURT_CALL`):**
   - Acquire `lock:court:{courtId}` via `RedlockService.acquireLock(key, 5_000)` (`try/finally` release with the returned fencing token).
   - Inside `prisma.$transaction`:
     - Verify `court.currentMatchId === null` (note `Court.currentMatchId` is `@unique` in [schema.prisma](file:///home/ichannnj/orca/e-smash/apps/api/prisma/schema.prisma#L162), preventing two matches from reserving the same court).
     - Conditionally update `Match` (`where: { id: matchId, roomId, status: MatchStatus.UP_NEXT }`) → `status: COURT_CALL`, `courtId`, `callAttempt: { increment: 1 }`, `callDeadline: now + CALL_TIMEOUT_MS`, and reserve `Court.currentMatchId = matchId` (or dedicated `reservedMatchId` if UI distinguishes `COURT_CALL` vs `LIVE` via `currentMatch.status`).
     - Auto-mark guest `MatchPlayer` rows (`userId === null`) with `lockedInAt = now` (or expose QM override) so guest players never deadlock a Court Call.
   - Outside transaction: enqueue BullMQ delayed job `court-call-${matchId}-${callAttempt}` and emit `court:call` to `user:{userId}` + `room:snapshot` to `room:{roomId}`.

2. **Simultaneous Player Lock-Ins (`POST /matches/:id/lock-in`):**
   - Inside `prisma.$transaction`:
     - Verify `match.status === COURT_CALL`.
     - Execute atomic conditional update on the player's row: `matchPlayer.updateMany({ where: { matchId, userId, lockedInAt: null }, data: { lockedInAt: new Date() } })`. (Idempotent: if already locked in, return current state without error.)
     - Query remaining un-locked human players: `count({ where: { matchId, userId: { not: null }, lockedInAt: null } })`.
     - If `remaining === 0`, perform an **atomic compare-and-set transition**: `match.updateMany({ where: { id: matchId, status: COURT_CALL }, data: { status: LIVE, startedAt: new Date(), callDeadline: null } })`.
   - Only if that transaction transitioned `COURT_CALL` → `LIVE` (`count === 1`): cancel BullMQ job `court-call-${matchId}-${callAttempt}` (best-effort `try/catch`), update participants to `PLAYING`, and emit `court:match_started` + `room:snapshot`.

3. **QM Force-Launch / Cancel vs. Timeout / Final Lock-In:**
   - Every transition (`ALL_READY`, `QM_FORCE_LAUNCH`, `QM_CANCEL`, `CALL_TIMEOUT`) gates on `where: { id: matchId, status: COURT_CALL, callAttempt }` inside `prisma.$transaction`:
     - **Timeout (`CALL_TIMEOUT`):** Revert `Match.status` → `UP_NEXT` (or bench no-show players per room policy), `courtId: null`, clear `Court.currentMatchId = null`, reset `MatchPlayer.lockedInAt = null`, and emit `court:call_expired` + `room:snapshot`.
     - **Cancel (`QM_CANCEL`):** Same cleanup + best-effort BullMQ job removal.
   - Because PostgreSQL row locks serialize concurrent updates on the same `Match` row, **at most one** actor can transition `status` out of `COURT_CALL`.

---

## 3. BWF "Game About to End" Heuristic

### 3.1 Exact BWF Rules in ESmash (`packages/shared/src/bwf/`)

From [constants.ts](file:///home/ichannnj/orca/e-smash/packages/shared/src/bwf/constants.ts#L1-L5) and [engine.ts](file:///home/ichannnj/orca/e-smash/packages/shared/src/bwf/engine.ts#L27-L110), ESmash supports three formats governed by [BWF Law 7 (Scoring System)](https://corporate.bwfbadminton.com/statutes/):

| Format (`MatchFormatKey`) | `targetPoints` | `capPoints` | `setsToWin` | `winByTwo` | Deuce & Cap Behavior (`isSetWon`)                                                                                                                       |
| :------------------------ | :------------: | :---------: | :---------: | :--------: | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SINGLE_SET_21`           |      `21`      |    `30`     |     `1`     |   `true`   | Wins at `21` if lead `>= 2`; at `20–20`, play continues until 2-point lead (`22–20`, ..., `29–27`) or **30-point sudden-death cap** (`30–28`, `30–29`). |
| `SINGLE_SET_30`           |      `30`      |    `30`     |     `1`     |  `false`   | First to `30` wins immediately (`30–29` wins; no win-by-two).                                                                                           |
| `BWF_BEST_OF_3`           |      `21`      |    `30`     |     `2`     |   `true`   | Same 21/30 set rule per set; match ends (`PENDING_CONFIRM`) when a team reaches `2` set wins.                                                           |

### 3.2 Exact Match-Point vs. Near-End ("About to End") Predicates

Notice that in `engine.ts`:

- **Exact Match Point (`isMatchPoint`):** A team is at **match point** iff scoring one more rally immediately transitions `state.status` from `"LIVE"` to `"PENDING_CONFIRM"`:

  ```ts
  export function isMatchPoint(state: BwfMatchState): boolean {
    if (state.status !== "LIVE") return false;
    return (
      applyScorePoint(state, 1).status === "PENDING_CONFIRM" ||
      applyScorePoint(state, 2).status === "PENDING_CONFIRM"
    );
  }
  ```
  - This single-source-of-truth check automatically handles every edge case: `20–19`, `20–20` (NOT match point), `21–20` (match point), `29–28` (match point), `29–29` (both teams at sudden-death match point), `SINGLE_SET_30` (`29–X`), and `BWF_BEST_OF_3` (only when the leading team already has `1` set won; Set 1 `20–10` is **set point**, not match point).

- **Practical "Game About to End" Lead-Time Heuristic (`isMatchNearEnd`):**
  Match point (`20–X`) only gives `ON_DECK` players ~15–30 seconds warning. To give queued players 2–3 minutes to warm up and walk courtside, define a **Near-End** predicate for the **clinching set**:
  1. Let `rule = BWF_RULES[state.format]`, `team1Sets = sets.filter(s => s.winner === 1).length`, `team2Sets = sets.filter(s => s.winner === 2).length`, and `activeSet` be `state.currentSet`.
  2. A team $T \in \{1, 2\}$ can **clinch the match in this set** iff `setsWon(T) === rule.setsToWin - 1`.
  3. Team $T$ is **near winning the match** (within `leadThreshold = 3` points, configurable) iff:
     - `setsWon(T) === rule.setsToWin - 1` **AND**
     - `score(T) >= rule.targetPoints - 3` (i.e., `>= 18` for `SINGLE_SET_21` / `BWF_BEST_OF_3`; `>= 27` for `SINGLE_SET_30`).
     - _(Optional refinement for `winByTwo` formats: if `score(T) >= 18 && score(other) <= 18`, 3 points wins; if already in deuce `>= 20–20`, `score >= 18` is already true.)_

### 3.3 Deduplication Against Deuce Swings & `undoPoint`

Without server-side deduplication, a `20–20` → `21–20` → `21–21` → `22–21` deuce battle or an umpire tapping **Undo** (`MatchesService.undoPoint`, [matches.service.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/matches/matches.service.ts#L173-L239)) would repeatedly re-trigger `"Game About to End"` reminders.

**Recommended Deduplication Design:**

1. **Persist Alert Latch on `Match` (PostgreSQL):** Add `nearEndAlertSentAt DateTime?` (and optionally `matchPointAlertSentAt DateTime?`, or `nearEndAlertedSet Int?` if `BWF_BEST_OF_3` should warn once in Set 2 when Team 1 is `1–0` up and again in Set 3 if Team 2 forces a decider).
2. **Atomic Check-and-Stamp in `scorePoint` Transaction:** Inside `MatchesService.scorePoint` ([matches.service.ts](file:///home/ichannnj/orca/e-smash/apps/api/src/matches/matches.service.ts#L95-L163)), evaluate `isMatchNearEnd(nextState)` against `match.nearEndAlertSentAt === null` (or `match.nearEndAlertedSet !== nextState.currentSet`). Only if the condition flips from un-alerted to alerted, set `nearEndAlertSentAt = new Date()` in the same `tx.match.update(...)`.
3. **Never Reset Latch on `undoPoint`:** Even if an umpire undoes point `18` back to `17` and re-scores `18`, `nearEndAlertSentAt` remains stamped so players are never spammed twice.
4. **Client-Side Guardrail:** Track seen alert keys (`${matchId}:near_end:${setNumber}`, `${matchId}:finished`) in the mobile store so duplicate socket deliveries or snapshot refreshes never replay sound/haptics or re-open an already dismissed popup.

---

## 4. Recommended Implementation Blueprint for ESmash

1. **Shared Contracts (`packages/shared/src/`):**
   - Add `COURT_CALL` to `MatchStatus` (`contracts/api.ts` + Prisma `schema.prisma`), plus `callDeadline`, `callAttempt`, and `lockedInAt` on `MatchPlayerView`.
   - Export pure BWF helpers `isMatchPoint(state)` and `isMatchNearEnd(state)` from `bwf/engine.ts` with unit tests covering `20–20`→`29–29` deuce/cap, `SINGLE_SET_30`, and `BWF_BEST_OF_3` Set 1 vs Set 2/3.
   - Add typed WS events in `contracts/events.ts`: `court:call`, `court:call_updated`, `match:near_end`, `match:finished`.
2. **Stateless Backend (`apps/api/src/`):**
   - Install `@socket.io/redis-adapter` and register `RedisIoAdapter` (`ioredis` pub/sub) in `main.ts`.
   - Authenticate all Socket.IO connections at handshake, join `user:{userId}`, and support `match:{matchId}` alongside `room:{roomId}`.
   - Implement `CourtCallQueue` (BullMQ delayed job `court-call-${matchId}-${callAttempt}`) + `RedlockService` `lock:court:{courtId}` + atomic Prisma state transitions for Lock In / Force Launch / Cancel / Timeout.
   - Latch `nearEndAlertSentAt` / `nearEndAlertedSet` inside `MatchesService.scorePoint` and emit `match:finished` from `MatchFinalizationService.finalizeMatch`.
3. **Cross-Platform Client (`apps/mobile/src/`):**
   - Promote Socket.IO connection lifecycle out of `RoomLobbyScreen` unmount so players in `match/[id]` or other tabs still receive `user:{userId}` alerts while in an active room, and reconcile active `COURT_CALL` / recent `COMPLETED` matches from `RoomSnapshot` on reconnect / `AppState` foregrounding.
   - Install `expo-notifications`, `expo-audio`, and `expo-haptics`; build a platform-safe `alertService` routing by `Platform.OS` + `AppState.currentState`, unlocking Web Audio on first user gesture, gating Web `Notification.requestPermission()` behind an explicit button (with iOS Safari PWA fallback), and ensuring `"Game About to End"` uses a non-blocking banner rather than interrupting active umpires.

---

## Sources

- **Expo & React Native Documentation:**
  - [Expo Notifications SDK 52](https://docs.expo.dev/versions/v52.0.0/sdk/notifications/)
  - [Expo Push Notifications Overview (Expo Go SDK 52/53 Android Notice)](https://docs.expo.dev/push-notifications/overview/)
  - [Expo Audio SDK 52 (`useAudioPlayer` / `createAudioPlayer`)](https://docs.expo.dev/versions/v52.0.0/sdk/audio/)
  - [Expo Haptics SDK 52](https://docs.expo.dev/versions/v52.0.0/sdk/haptics/)
  - [React Native 0.76 `AppState`](https://reactnative.dev/docs/0.76/appstate)
  - [React Native for Web `AppState`](https://necolas.github.io/react-native-web/docs/app-state/)
- **Web Platform & Standards:**
  - [MDN Autoplay Guide for Media and Web Audio APIs](https://developer.mozilla.org/en-US/docs/Web/Media/Autoplay_guide)
  - [MDN Using the Notifications API](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API/Using_the_Notifications_API)
  - [WebKit: Web Push for Web Apps on iOS and iPadOS 16.4+](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- **Backend Real-Time & Distributed Systems:**
  - [Socket.IO v4 Redis Adapter (`createAdapter` / `createShardedAdapter` / `ioredis`)](https://socket.io/docs/v4/redis-adapter/)
  - [Socket.IO v4 Connection State Recovery](https://socket.io/docs/v4/connection-state-recovery)
  - [NestJS WebSockets Adapters (`IoAdapter`)](https://docs.nestjs.com/websockets/adapter)
  - [NestJS Fastify Integration](https://docs.nestjs.com/techniques/fastify)
  - [BullMQ Delayed Jobs](https://docs.bullmq.io/guide/jobs/delayed) & [BullMQ Job IDs / Uniqueness](https://docs.bullmq.io/guide/jobs/job-ids)
- **Badminton Rules:**
  - [BWF Statutes / Laws of Badminton (Law 7: Scoring System)](https://corporate.bwfbadminton.com/statutes/)
- **ESmash Codebase Sources:**
  - `docs/adr/0003-stateless-cluster-redis-fabric.md`, `packages/shared/src/bwf/constants.ts`, `packages/shared/src/bwf/engine.ts`, `packages/shared/src/contracts/events.ts`, `packages/shared/src/contracts/api.ts`, `apps/api/package.json`, `apps/api/src/main.ts`, `apps/api/prisma/schema.prisma`, `apps/api/src/rooms/rooms.gateway.ts`, `apps/api/src/rooms/room-court.service.ts`, `apps/api/src/matches/matches.service.ts`, `apps/api/src/matches/matches.confirm-queue.ts`, `apps/api/src/matches/match-finalization.service.ts`, `apps/api/src/redis/redlock.service.ts`, `apps/mobile/package.json`, `apps/mobile/src/sockets/roomSocket.ts`, `apps/mobile/app/room/[id]/index.tsx`, `apps/mobile/app/match/[id]/index.tsx`.
