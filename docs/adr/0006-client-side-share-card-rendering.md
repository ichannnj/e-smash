# ADR-0006: Client-Side Share Card Rendering (9:16 Posters & Transparent Story Stickers)

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Players want Strava-style bragging-rights graphics (**Share Cards** and transparent **Story Stickers**) for Instagram/Facebook Stories covering **Weekly Leaderboard** / **Session Leaderboard** / **Club Leaderboard** ranks, Match victories, **HeadToHead (Beat List)** rivalries, and **Club** post-session recaps. Rendering images on the backend (e.g., Satori/Sharp/Puppeteer) would add CPU-heavy image synthesis and storage/caching concerns to stateless NestJS API pods (Invariant #1), while direct `instagram-stories://` / `facebook-stories://` deep links require a registered Meta App ID and custom native builds (blocking Expo Go and Web).

## Decision

1. **Client-Side High-Resolution PNG Synthesis:** Render **Share Cards** locally on the device from existing API payloads (`packages/shared` contracts) — capturing off-screen/preview React Native views with `react-native-view-shot` (`result: "tmpfile"`, `format: "png"`, transparent background support for **Story Stickers**) on iOS/Android, and HTML5 Canvas / SVG-to-PNG on Web.
2. **Dual Strava-Style Output Modes:** Support both **9:16 Full-Bleed Story Posters** (`1080×1920`, honoring IG/FB top/bottom UI safe zones) and **Transparent Story Stickers** (light-ink and dark-ink variants with alpha transparency so players can layer stats over their own court photos/videos).
3. **Universal OS Share Delivery First:** Deliver exported PNGs through the platform's native share sheet (`expo-sharing`), camera-roll save (`expo-media-library` when permitted), and Web Share API (`navigator.share({ files })`) with automatic PNG download fallback. Direct Meta Story URL-scheme deep-linking remains an optional future enhancement behind a Meta App ID config.

## Considered Options

- **Server-side OG/Story PNG rendering in NestJS (`@vercel/og` / Satori / Sharp):** Rejected to keep API pods lightweight and stateless, avoid CDN/storage egress for ephemeral story images, and enable instant offline-safe preset toggling (Light/Dark Poster vs Light/Dark Transparent Sticker).
- **Direct Meta Stories SDK / `react-native-share` only:** Rejected as the primary path because it requires a verified Meta App ID, breaks Expo Go development, and does not cover Web.

## Consequences

- Zero new NestJS endpoints or Prisma schema changes are required for the initial 4 Share Card types.
- Native and Web renderers share a single pure TypeScript view-model and layout spec so copy, metrics, presets, and safe-zone geometry stay identical across platforms.
