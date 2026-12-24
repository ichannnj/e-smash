# Changelog

## [0.1.1](https://github.com/ichannnj/e-smash/compare/v0.1.0...v0.1.1) (2026-12-24)


### Features

* **api:** add automatic 5-min keep-alive for db and backend ([709837d](https://github.com/ichannnj/e-smash/commit/709837d44210c0fe31cc00c140e6d1856b9bdc5f))
* **api:** add Supabase JWT auth guard, onboarding, and guest claim flow ([728d9e7](https://github.com/ichannnj/e-smash/commit/728d9e75f2ac1dd8bbaea4956af70f8e20b4516e))
* **api:** harden Supabase JWT verification and onboarding ([a7a6d10](https://github.com/ichannnj/e-smash/commit/a7a6d10cb484a88b79292d67ae546a719dcc750a))
* **api:** harden Supabase JWT verification and onboarding ([68dac55](https://github.com/ichannnj/e-smash/commit/68dac55cc9038490decf07552b50afabfd36dd28))
* **api:** Supabase JWT auth guard, onboarding & guest claim flow ([42aca9e](https://github.com/ichannnj/e-smash/commit/42aca9e67d7cec66e18feb90822883bd79185363))
* **auth:** implement email+password auth, recovery, account editing & deletion ([#45](https://github.com/ichannnj/e-smash/issues/45)) ([#53](https://github.com/ichannnj/e-smash/issues/53)) ([1daf8f6](https://github.com/ichannnj/e-smash/commit/1daf8f67ccf8678659bd159eac6502b9bd8fef1a))
* **clubs:** persistent Clubs, roles, soft leave/rejoin, and 1-tap sessions ([#16](https://github.com/ichannnj/e-smash/issues/16)) ([#23](https://github.com/ichannnj/e-smash/issues/23)) ([756112f](https://github.com/ichannnj/e-smash/commit/756112f66721f14f81fbf05e72a2f7fd523007da))
* **matches:** bwf rules engine, redlock umpire lock, sequence scoring & bullmq 60s confirm ([#10](https://github.com/ichannnj/e-smash/issues/10)) ([4aee9a7](https://github.com/ichannnj/e-smash/commit/4aee9a7cda817ddc2e921f7fa0588652cd30abe1))
* **mobile:** add Expo mobile app UI, responsive desktop layout, and club/session docs ([#19](https://github.com/ichannnj/e-smash/issues/19)) ([839ccee](https://github.com/ichannnj/e-smash/commit/839ccee79f59c8352fa7f0a561fec9d3263d19e3))
* **mobile:** add persistent Supabase auth and login flows ([4832473](https://github.com/ichannnj/e-smash/commit/4832473367f2caaa3d0b4101e78a23fd5ee4c26f))
* **mobile:** add persistent Supabase auth and login flows ([3095be4](https://github.com/ichannnj/e-smash/commit/3095be4ef232522ad21de02b0aabf581c3053759))
* **mobile:** Expo mobile app screens, responsive desktop layout, API endpoints, and study hub ([#12](https://github.com/ichannnj/e-smash/issues/12)) ([115dfd9](https://github.com/ichannnj/e-smash/commit/115dfd99e25cf14088998fa1f1dab94b2a2d5894))
* **queue:** add min-heap wait-priority queue, bounded 2v2 matchmaker, and QM overrides ([#9](https://github.com/ichannnj/e-smash/issues/9)) ([e44d057](https://github.com/ichannnj/e-smash/commit/e44d057e6f235a910d5bf261021b25b618f4b324))
* **rooms:** enforce PRIVATE visibility and allow ACTIVE late joins ([#14](https://github.com/ichannnj/e-smash/issues/14)) ([#20](https://github.com/ichannnj/e-smash/issues/20)) ([d9ee5b6](https://github.com/ichannnj/e-smash/commit/d9ee5b6d903d07812077dbbd1d27ff2dd5cc2d9c))
* **rooms:** implement room creation, join codes, courts, and Socket.IO snapshots ([813d38d](https://github.com/ichannnj/e-smash/commit/813d38d8d1b4303a20bc6ee98d33b4153657e371))
* **rooms:** mid-session room leave and rejoin ([#15](https://github.com/ichannnj/e-smash/issues/15)) ([#21](https://github.com/ichannnj/e-smash/issues/21)) ([c79319f](https://github.com/ichannnj/e-smash/commit/c79319f3f457f4beac9d529ee722716f6193f000))
* **rooms:** Room creation, QR/6-char join code, Courts & Co-QM delegation ([f8b6c5c](https://github.com/ichannnj/e-smash/commit/f8b6c5c78a1fdc844075c00fb10169cd7b359b11))
* **stats,clubs:** live session leaderboard with guests, claim backfill, and recap ([#18](https://github.com/ichannnj/e-smash/issues/18)) ([#25](https://github.com/ichannnj/e-smash/issues/25)) ([5df44c8](https://github.com/ichannnj/e-smash/commit/5df44c8339057f9a129eca9c16542a9ddbfcb7a1))
* **stats:** add club ratings, scoped head-to-head, and ranked gating ([#17](https://github.com/ichannnj/e-smash/issues/17)) ([#24](https://github.com/ichannnj/e-smash/issues/24)) ([5ffc743](https://github.com/ichannnj/e-smash/commit/5ffc74344e24a258abcbb787582356646667749b))
* **stats:** redis zset leaderboards, elo ratings & head-to-head beat list ([#11](https://github.com/ichannnj/e-smash/issues/11)) ([21f7874](https://github.com/ichannnj/e-smash/commit/21f7874a405c82edfc432e50c35ed10de8023080))


### Bug Fixes

* **api:** ping /health/live in KeepAliveService ([f0b4aa9](https://github.com/ichannnj/e-smash/commit/f0b4aa91c57cb8901acfb7545e05407a11792b08))
* **api:** support dual-stack redis and handle connection errors gracefully ([1209f5a](https://github.com/ichannnj/e-smash/commit/1209f5ac16f73d1181457fffa8fefc4c725be4ef))
* **ci:** eliminate authStorage test flake and typecheck/lint prisma seed ([#66](https://github.com/ichannnj/e-smash/issues/66)) ([7b5c203](https://github.com/ichannnj/e-smash/commit/7b5c203f23f44b3aa45dd033463048b5025a9a1d))
* **ci:** move secrets check out of step if condition in cd-api.yml ([#62](https://github.com/ichannnj/e-smash/issues/62)) ([c2ed780](https://github.com/ichannnj/e-smash/commit/c2ed780f966801778c4e9f6270a1e33e4c6e53d4))
* **ci:** resolve CD workflow secret checks and prod dependency audit ([4e8363f](https://github.com/ichannnj/e-smash/commit/4e8363f14781c3c02814a435196d335c044a77de))
* **ci:** resolve CD workflow secret checks and prod dependency audit ([62fef41](https://github.com/ichannnj/e-smash/commit/62fef4163be04e2322c39770089448c3661ba4e6))
* **deps:** set msgpackr-extract allowBuilds to false in pnpm-workspace.yaml ([2f811f0](https://github.com/ichannnj/e-smash/commit/2f811f09dc35dc855a7d9764bcbe0475a3996c6b))
* **docker:** copy .npmrc into deps stage ([e4170c3](https://github.com/ichannnj/e-smash/commit/e4170c3faa07dda77c4faa4b57839cc15acea1b3))
* **docker:** pass --config.strict-dep-builds=false to pnpm install ([2b888cf](https://github.com/ichannnj/e-smash/commit/2b888cfbe783ec06562ead072e1dbcae9497c4ee))
* **mobile:** build @esmash/shared before expo web export ([3d65a50](https://github.com/ichannnj/e-smash/commit/3d65a5021a8a0dd27920ea7f6897c445d9ed9f85))
* **mobile:** hide Google sign-in button until OAuth provider is enabled ([304308b](https://github.com/ichannnj/e-smash/commit/304308b2c685968d8734772ade7dbd002e6f5723))
* **mobile:** hide Google sign-in button until OAuth provider is enabled ([f706835](https://github.com/ichannnj/e-smash/commit/f706835ecc08803324a50479eeef8d0b6b61208c))
* **shared:** replace control-char regex with charCode filter for eslint ([#54](https://github.com/ichannnj/e-smash/issues/54)) ([1e9cfad](https://github.com/ichannnj/e-smash/commit/1e9cfadfc97817ea11f4e95a5da5172ef1021706))
