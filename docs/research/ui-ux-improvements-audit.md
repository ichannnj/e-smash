# Research & UI/UX Audit: ESmash Mobile & Web (`apps/mobile/`)

**Date:** 2026-12-25  
**Scope:** Codebase UI/UX audit of `apps/mobile/` and primary-source investigation of Expo SDK 52 (`~52.0.38`), React Native `0.76.7`, NativeWind v4 (`^4.1.23`), TanStack Query v5 (`^5.108.6`), Apple HIG, and WCAG 2.2 standards.

---

## Executive Summary

Auditing all 36 screen and component files under `apps/mobile/app/` and `apps/mobile/src/components/` surfaced six high-leverage UI/UX improvement areas:

1. **Zero Skeleton Loading & False Empty-State Flashes:** Only two `ActivityIndicator` usages exist across the entire app (`src/components/AuthGate.tsx` L9, `src/components/auth/DevQuickSwitch.tsx` L57). Data-fetching screens (`HomeHubScreen`, `RoomLobbyScreen`, `LiveScoreboardScreen`, `ClubDetailScreen`, `BeatListScreen`, `ClubsSection`, and club sub-panels) omit `isPending` branches, causing layout shift (CLS), blank screens, or false empty-state copy while requests resolve.
2. **Inconsistent Button Press & Per-Action Loading Feedback:** Only 15 `<Pressable>` usages across 7 files define `active:` feedback, and screens share a single coarse `busy` boolean (`RoomLobbyScreen`, `LiveScoreboardScreen`, `HomeHubScreen`, `SecurityScreen`). Tapping an action gives no visual sign of _which_ button or card is loading, and handlers lack synchronous double-tap locks.
3. **Live Scoreboard (`match/[id]/index.tsx`) Domain Ergonomics:** `+1 Point` team cards allow non-umpires to trigger lock errors instead of gating on `isUmpire`, the serving indicator compares scores instead of tracking rally possession, internal `"Sync Seq #N"` text is exposed to players, and the 60s `Confirmation Window` modal lacks `onRequestClose` and `<10s` urgency cues.
4. **Dead Controls, Broken Cross-Tab Links & Socket Reconnect UX:** `RoomLobbyScreen` (`L158`) renders an un-clickable `<Copy />` icon, `RoomUpNextCard` (`L134–137`) renders an `Override` button with no `onPress`, `BeatListScreen` (`stats.tsx` L44–49) routes `"Session Live"` to `"Weekly Global"` instead of `?tab=session`, and `roomSocket.ts` does not surface `connect_error` / reconnect controls.
5. **Keyboard & Viewport Ergonomics in Modals/Forms:** `HostSessionModal`, `RoomSettingsModal`, `RoomManualQueueModal`, `LeaderboardShareModal`, `EditProfileScreen`, and `SecurityScreen` omit `KeyboardAvoidingView` (and `HostSessionModal` omits a scroll container and `onRequestClose`).
6. **Design System Drift, File-Size Limit & Accessibility:** Screens split between raw `#080C16`/`#0F1623` hex values and Tailwind `slate-*`/`emerald-*` classes; `room/[id]/index.tsx` (392 non-blank/comment lines) and `leaderboards.tsx` (375 lines) exceed ESLint's 350 LOC limit; and interactive controls lack `accessibilityRole`, `accessibilityState`, and `>= 44×44pt` touch targets.

---

## 1. Stack & Configuration Baseline

- **Runtime & Packages (`apps/mobile/package.json` L13–42, `apps/mobile/app.json` L10–19):**
  - Expo SDK `~52.0.38`, React `18.3.1`, React Native `0.76.7`, `react-native-web ~0.19.13`, `expo-router ~4.0.19`, `nativewind ^4.1.23`, `@tanstack/react-query ^5.108.6`, `socket.io-client ^4.8.4`, `zustand ^5.1.0`, `lucide-react-native ^1.88.0`.
  - Targets `platforms: ["ios", "android", "web"]` with static web export (`expo export --platform web --output-dir dist-web` in `apps/mobile/package.json` L8).
  - `react-native-reanimated`, `expo-haptics`, and `expo-clipboard` are not yet installed.
- **Styling & Lint (`apps/mobile/tailwind.config.js`, `apps/mobile/babel.config.js`, `eslint.config.mjs`):**
  - `tailwind.config.js` has `theme.extend: {}` with no semantic tokens.
  - `babel.config.js` uses `babel-preset-expo` (`jsxImportSource: "nativewind"`) and `nativewind/babel`. In Expo SDK 52, `babel-preset-expo` automatically configures the Reanimated Babel transform once `react-native-reanimated` is installed.
  - `eslint.config.mjs` L32 enforces `"max-lines": ["warn", { max: 350, skipBlankLines: true, skipComments: true }]`.

---

## 2. Primary-Source Technical Findings

### 2.1 Skeleton Loading Animations (iOS, Android & Static Web)

- **NativeWind `animate-pulse` Limitation ([NativeWind Installation](https://www.nativewind.dev/docs/getting-started/installation), [NativeWind Animations](https://www.nativewind.dev/docs/core-concepts/animations)):** NativeWind v4 requires `react-native-reanimated` as a peer dependency for animation utilities and notes caveats around unmounting conditional animations on native.
- **UI-Thread Reanimated Pulse + Reduced Motion ([Expo SDK 52 Reanimated](https://docs.expo.dev/versions/v52.0.0/sdk/reanimated/), [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/)):** Using `react-native-reanimated` (`useSharedValue`, `withRepeat`, `withTiming`, `useAnimatedStyle`) to animate `opacity` (`0.45 ↔ 0.9`, `1000ms` `Easing.inOut(Easing.ease)`) runs on the UI thread across iOS/Android and via RAF/CSS on Web with zero gradient/masking dependencies (`expo-linear-gradient`). Pairing with `useReducedMotion()` (`ReduceMotion.System`) renders a static neutral opacity (`0.6`) when system Reduce Motion is enabled.
- **Screen-Reader Hiding ([RN 0.76 Accessibility](https://reactnative.dev/docs/0.76/accessibility)):** Decorative skeleton blocks should hide from VoiceOver/TalkBack (`accessibilityElementsHidden` and `importantForAccessibility="no-hide-descendants"`).

### 2.2 Button Press, Per-Action Loading & Haptics

- **Press & Busy Semantics ([RN 0.76 Pressable](https://reactnative.dev/docs/0.76/pressable), [RN 0.76 Accessibility](https://reactnative.dev/docs/0.76/accessibility)):** Use `Pressable` `onPressIn`/`onPressOut` for immediate `scale(0.97)` feedback (`120ms` ease-out) plus surface color feedback, and expose `accessibilityRole="button"`, `accessibilityLabel`, and `accessibilityState={{ disabled, busy }}`.
- **Double-Tap Prevention:** React `setState` (`setBusy(true)`) is asynchronous across a render cycle and cannot block two taps arriving within the same frame; a synchronous `useRef` action-key lock (`Set<string>`) prevents duplicate API mutations immediately on press.
- **Cross-Platform Haptics ([Expo SDK 52 Haptics](https://docs.expo.dev/versions/v52.0.0/sdk/haptics/)):** `expo-haptics` triggers Taptic Engine on iOS, `Vibrator` on Android, and safely falls back to `navigator.vibrate()` / no-op on Web browsers. Wrap calls in a safe helper so desktop/unsupported browsers never throw.

### 2.3 Four UI States, Touch Targets & Keyboard Safety

- **Query Lifecycle & Pull-to-Refresh ([TanStack Query v5 Queries](https://tanstack.com/query/v5/docs/framework/react/guides/queries), [RN 0.76 RefreshControl](https://reactnative.dev/docs/0.76/refreshcontrol)):** Branch on `isPending` (no cached data yet) for skeletons, `isError` for retry UI (`accessibilityRole="alert"`), empty arrays for empty states, and `isRefetching` for `RefreshControl`.
- **Minimum Touch Targets ([Apple HIG](https://developer.apple.com/design/human-interface-guidelines/), [WCAG 2.2 SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)):** Apple HIG requires **44×44 pt**; WCAG 2.2 AA requires **24×24 CSS px** (AAA **44×44 CSS px**). Small icon/text controls (`ChevronLeft`, `ArrowLeft`, `Share`, `Show`/`Hide`, `Unlink`, modal `Close`) need `min-h-[44px] min-w-[44px]` or `hitSlop`.
- **Keyboard Handling ([Expo Keyboard Handling Guide](https://docs.expo.dev/guides/keyboard-handling/)):** Form modals and screens should wrap content in `KeyboardAvoidingView` (`behavior={Platform.OS === "ios" ? "padding" : "height"}`) + `ScrollView` with `keyboardShouldPersistTaps="handled"`.

---

## 3. Codebase Findings Summary (Exact File & Line References)

| Area                        | Observed Gaps                                                                                                                                    | Locations                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Skeletons & `isPending`** | Missing loading UI, CLS, or false empty-state text while loading                                                                                 | `AuthGate.tsx` L6–13; `(tabs)/index.tsx` L32–36, L213–251; `room/[id]/index.tsx` L33–44; `match/[id]/index.tsx` L31–44; `club/[id].tsx` L51–57, L159; `(tabs)/stats.tsx` L10–15, L56–66; `(tabs)/leaderboards.tsx` L321–329; `ClubsSection.tsx` L36–40, L158; `ClubActivityFeed.tsx` L11–30; `ClubStatsPanels.tsx` L11–40, L70–80; `ClubRecapPanel.tsx` L31–38, L84–90 |
| **Press & Loading UX**      | Missing `active:` states, single shared `busy` boolean, no per-button spinners                                                                   | `room/[id]/index.tsx` L29, L62–72, L86–213; `match/[id]/index.tsx` L28, L61–72; `account/security.tsx` L31, L234–337; `auth/AuthForm.tsx` L25, L278–332; `RoomUpNextCard.tsx` L109–171; `(tabs)/index.tsx` L30                                                                                                                                                         |
| **Error, Empty & Refresh**  | Missing `isError` retry states, missing empty state on rooms, zero `RefreshControl`                                                              | `(tabs)/index.tsx` L32–36, L213–251; `room/[id]/index.tsx` L33–44; `match/[id]/index.tsx` L31–36; `club/[id].tsx` L51–55; `(tabs)/stats.tsx` L10–13; `ClubsSection.tsx` L36–40                                                                                                                                                                                         |
| **Domain UX & Bugs**        | Inert `<Copy />` & `Override`, broken `stats.tsx` tab link, spectator score-tap error, serving heuristic, `Sync Seq #` leak, web-only QR message | `room/[id]/index.tsx` L158; `RoomUpNextCard.tsx` L134–137; `(tabs)/stats.tsx` L44–49; `(tabs)/index.tsx` L181–186; `match/[id]/index.tsx` L74, L158–249, L291–362                                                                                                                                                                                                      |
| **Modals & Keyboard**       | Missing `KeyboardAvoidingView`, scroll container, `onRequestClose`                                                                               | `HostSessionModal.tsx` L52–233; `RoomSettingsModal.tsx` L54–186; `RoomManualQueueModal.tsx` L64–182; `LeaderboardShareModal.tsx` L24, L126                                                                                                                                                                                                                             |
| **Accessibility & LOC**     | Missing roles/states/live regions, `<44pt` targets, palette split, `>350` LOC files                                                              | `room/[id]/index.tsx` (392 LOC); `(tabs)/leaderboards.tsx` (375 LOC); `match/[id]/index.tsx` (344 LOC); `AuthGate.tsx`, `AuthForm.tsx`, `MagicLinkForm.tsx`                                                                                                                                                                                                            |

---

## 4. Prioritized Implementation Tickets

1. **Ticket 1 (`priority:high`):** Shared UI primitives (`AppButton`, `PressableCard`, `Skeleton`), dark-court `tailwind.config.js` tokens, `usePendingAction` double-tap lock, and skeleton rollout across all screens.
2. **Ticket 2 (`priority:high`):** Live Scoreboard (`match/[id]/index.tsx`) modularization (<350 LOC), umpire/spectator tap guard, serving indicator accuracy, removal of `Sync Seq #` leak, and confirmation modal `onRequestClose` + `<10s` urgency polish.
3. **Ticket 3 (`priority:medium`):** Room Lobby (`room/[id]/index.tsx`) modularization (<350 LOC), working room-code copy + `Override` control resolution, `roomSocket.ts` `connect_error` / reconnect banner + manual resync, and `GLOSSARY.md` copy cleanup.
4. **Ticket 4 (`priority:medium`):** Core tabs (`Home`, `Rankings`, `Stats`) and `ClubDetail` four-state UX (`isError` retry, empty states, `RefreshControl`), `leaderboards.tsx` modularization (<350 LOC), cross-tab `?tab=session` fix, and platform-gated QR action.
5. **Ticket 5 (`priority:medium`):** Reusable `BottomSheetModal` (`KeyboardAvoidingView` + `ScrollView` + `onRequestClose`), QR image placeholder/error state, and keyboard-safe auth/account forms.
6. **Ticket 6 (`priority:medium`, `accessibility`):** WCAG 2.2 / Apple HIG accessibility pass (`>= 44×44pt` touch targets, `accessibilityRole`/`State`/`LiveRegion`, Dynamic Type audit) and Slate vs `#080C16` palette unification.
