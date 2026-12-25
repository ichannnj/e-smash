---
name: ESmash
description: Night-court badminton queueing, live scoring, and bragging-rights rivalry platform across iOS, Android, and Web.
colors:
  court-emerald-dark: "#10B981"
  court-emerald-light: "#047857"
  shuttle-volt-dark: "#A3E635"
  shuttle-volt-light: "#4D7C0F"
  smash-coral-dark: "#FF6338"
  smash-coral-dark-pressed: "#E85028"
  smash-coral-light: "#D63B16"
  smash-coral-light-pressed: "#B83010"
  on-cta-dark: "#140603"
  on-cta-light: "#FFFFFF"
  dark-canvas: "#080E12"
  dark-surface: "#101A20"
  dark-surface-pressed: "#16242C"
  dark-border: "#1E3038"
  dark-ink: "#F4FAF7"
  dark-muted: "#95ACA6"
  dark-subtle: "#7E9790"
  light-canvas: "#F4F8F6"
  light-surface: "#FFFFFF"
  light-surface-pressed: "#EAF2EE"
  light-border: "#D2DFDA"
  light-ink: "#0B1D17"
  light-muted: "#445E56"
  light-subtle: "#5D756D"
  info-dark: "#38BDF8"
  info-light: "#0369A1"
  warning-dark: "#F59E0B"
  warning-light: "#B45309"
  danger-dark: "#F87171"
  danger-light: "#DC2626"
typography:
  display:
    fontFamily: "System, -apple-system, BlinkMacSystemFont, Roboto, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 900
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "System, -apple-system, BlinkMacSystemFont, Roboto, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 900
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "System, -apple-system, BlinkMacSystemFont, Roboto, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.25
  body:
    fontFamily: "System, -apple-system, BlinkMacSystemFont, Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "System, -apple-system, BlinkMacSystemFont, Roboto, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.14em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  sheet: "24px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary-dark:
    backgroundColor: "{colors.smash-coral-dark}"
    textColor: "{colors.on-cta-dark}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "44px"
  button-primary-light:
    backgroundColor: "{colors.smash-coral-light}"
    textColor: "{colors.on-cta-light}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "44px"
  card-dark:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  card-light:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
---

# Design System: ESmash

## Overview

**Creative North Star: "Floodlit Court & Chalk Line"**

ESmash lives courtside between rallies: sweaty thumbs, bright gymnasium fluorescent lights, dark night-session halls, and quick post-match bragging rights shared to Instagram and Facebook Stories. The visual world pairs the crisp geometry of a badminton court (deep emerald turf, crisp chalk lines, neon shuttlecock volt) with one unapologetically clashing **Smash Coral** action color reserved strictly for primary buttons and CTAs.

Operational screens (Room Lobby, Live Scoreboard, Queue, Club Management) prioritize speed, scannability, and zero-misclick clarity (**Operate** mode). Shareable bragging-rights artifacts (**Share Cards** and transparent **Story Stickers**) shift into bold editorial sports graphics (**Experience** mode) built for 9:16 social stories.

**Key Characteristics:**

- **Dual Composed Themes:** `Deep Court Night` (Dark) and `Crisp Court Chalk` (Light), each independently contrast-tuned for WCAG 2.2 AA rather than mechanically inverted.
- **2 Harmonious + 1 Contrasting CTA:** `Court Emerald` + `Shuttle Volt` own brand identity, active selections, and badminton energy; `Smash Coral` owns primary actions so taps are unmistakable.
- **All-Mobile-Sizes Ergonomics:** Safe-area aware from 320px compact phones through 430px+ phablets and desktop web, with `≥ 44×44pt` touch targets everywhere.
- **Branded Boot, Targeted Skeletons:** Initial app launch displays the ESmash logo **Boot Screen**; in-app data fetching uses layout-matched skeletons.

## Colors

A disciplined 2-harmonious + 1-contrasting triad anchored on cool court-tinted neutrals, paired with distinct semantic status colors.

### Primary & Secondary (The 2 Harmonious Court Colors)

- **Court Emerald** (Dark `#10B981`, Light `#047857`): Core brand anchor, active court highlights, win progress bars, verified/locked-in states, and ELO badges.
- **Shuttle Volt** (Dark `#A3E635`, Light `#4D7C0F` on `#ECFCCB` badge surface): High-velocity shuttlecock energy, eyebrow labels, active tab highlights, live indicators, and Share Card hero accents.

### Contrasting Action Accent (The 1 Clashing Button Color)

- **Smash Coral** (Dark `#FF6338` with `#140603` ink [6.71:1]; Light `#D63B16` with `#FFFFFF` ink [4.67:1]): Intentionally complementary/clashing against Emerald & Volt. Reserved exclusively for primary CTA buttons (`AppButton` primary variant: Join Room, Host New Room, Launch Match, Lock In, Confirm Result, Share Card). Never spent on passive decorative badges.

### Neutrals (Composed per Theme)

- **Deep Court Night (Dark):** Canvas `#080E12`, Elevated Surface `#101A20`, Pressed `#16242C`, Border `#1E3038`, Primary Ink `#F4FAF7`, Muted `#95ACA6`, Subtle `#7E9790`.
- **Crisp Court Chalk (Light):** Canvas `#F4F8F6`, Elevated Surface `#FFFFFF`, Pressed `#EAF2EE`, Border `#D2DFDA`, Primary Ink `#0B1D17`, Muted `#445E56`, Subtle `#5D756D`.

### Semantic Status

- **Info:** Dark `#38BDF8` / Light `#0369A1` (Singles ELO, Team 2 accents, room codes).
- **Warning:** Dark `#F59E0B` / Light `#B45309` (#1 podium gold, 60s confirmation timer).
- **Danger:** Dark `#F87171` / Light `#DC2626` (destructive buttons, trailing H2H delta, `<10s` urgency, errors).

### Named Rules

- **The Unspent Coral Rule.** Primary CTA buttons are the only elements allowed to wear solid **Smash Coral**. If everything glows coral, nothing commands the tap.
- **The No-Raw-White Rule.** Screens must never use raw `text-white` or static hex literals for themeable surfaces/text; every surface, border, and ink value reads from semantic `court.*` CSS variables or the reactive `useThemeColors()` hook.

## Typography

**Display / Body / Label Fonts:** Native platform sans-serif (`SF Pro` on iOS, `Roboto` on Android, system sans on Web) paired with tabular numerals for scores, countdowns, ELO ratings, and rankings.

### Hierarchy

- **Display** (`900`, `36px–72px`, `leading-none`, `-0.025em`): Live scoreboard numbers and Share Card hero rank/score.
- **Headline** (`900`, `24px–30px`, `leading-tight`, `-0.02em`): Screen headers (`Rankings & Stats`, `Live Match`, `Hey, Player`).
- **Title** (`800`, `16px–18px`, `leading-snug`): Card titles, modal titles, player names.
- **Body** (`500`, `14px`, `leading-relaxed`): Helper copy, match details, status messages.
- **Label** (`700`, `11px`, `uppercase`, `tracking-[0.14em–0.2em]`): Eyebrows, badges, stat labels.

## Layout

- **Mobile-First Fluid Containers:** Full-width with `px-4` (compact phones `< 375px`) to `px-5` (standard phones) and `md:px-8`, centered desktop containers (`max-w-md` → `md:max-w-5xl` / `md:max-w-6xl`).
- **Safe Areas Everywhere:** Every root scroll view and custom tab bar consumes `useSafeAreaInsets()` so headers never collide with notches/Dynamic Island and bottom tabs/sheets clear the home indicator.
- **Responsive Breakpoints:** Compact phone (`< 360px`), standard phone (`360–430px`), tablet/web split (`md: ≥ 768px`, `lg: ≥ 1024px`). Narrow phones compact podium padding, allow segmented tabs to fit cleanly without clipping, and prevent horizontal overflow.
- **9:16 Share Card Safe Zones:** `1080×1920` Story Posters keep all essential text, rank badges, and QR codes inside the IG/FB Story safe zone (top `≥ 250px` / ~13%, bottom `≥ 340px` / ~18%, sides `≥ 64px` / ~6%).

## Elevation & Depth

ESmash uses **crisp tonal layering and 1px hairline borders** rather than heavy drop shadows:

- **Dark Mode:** Canvas `#080E12` → Surface `#101A20` → Pressed `#16242C`, separated by `#1E3038` 1px borders.
- **Light Mode:** Tinted Chalk Canvas `#F4F8F6` → Pure White Surface `#FFFFFF` with crisp `#D2DFDA` 1px borders (and subtle ambient elevation on floating sheets/cards).
- **Modal Scrim:** Dimmed translucent backdrop (`bg-black/70` dark, `bg-slate-950/50` light) framing bottom sheets and dialogs.

## Shapes

- **Cards & Panels:** `rounded-2xl` (`16px`) to `rounded-[20px]` (`20px`) with 1px semantic borders.
- **Buttons & Inputs:** `rounded-xl` (`12px`), minimum height `44px`.
- **Badges & Pills:** `rounded-md` (`8px`) for compact tags/codes; `rounded-full` for avatars, status pills, and sheet drag handles.
- **Bottom Sheets & Modals:** `rounded-t-3xl` (`24px`) on phones, centered `rounded-3xl` dialog on `md:` desktop viewports.

## Components

- **Primary CTA (`AppButton` `variant="primary"`):** Solid **Smash Coral**, `min-h-[44px]`, `rounded-xl`, `scale(0.97)` UI-thread Reanimated press feedback + light haptic impact, synchronous double-tap lock, inline spinner preserving width while loading.
- **Secondary / Outline / Ghost / Destructive Buttons:** Neutral elevated surface or bordered transparent controls with theme-aware ink and semantic danger styling for destructive actions.
- **Bottom Sheets (`BottomSheetModal`):** Visible top handle pill, accessible close button (`44×44pt`), **tap/click outside backdrop to dismiss**, Web `Escape` key dismissal, `KeyboardAvoidingView` + `ScrollView` (`keyboardShouldPersistTaps="handled"`), safe-area bottom padding.
- **Critical Live Modals (`CourtCallModal`, `MatchConfirmModal`):** Explicit-action only (backdrop tap disabled to prevent accidental mid-court dismissal), high-visibility countdown urgency (`< 10s` danger shift).
- **Branded Boot Screen (`AuthLoadingScreen`):** Centered theme-aware `ShuttlecockLogo` + `ESmash` wordmark with gentle Reanimated breathing pulse (static when Reduce Motion is enabled), seamlessly bridged from native `expo-splash-screen`. Never renders form skeletons.
- **Share Card Modal (`ShareCardModal`):** Live scaled preview of **Share Cards** (`Leaderboard Rank`, `Match Victory`, `Beat List Rivalry`, `Post-Session Recap`) with 4 presets (`Dark Court Poster`, `Light Chalk Poster`, `Sticker Light Ink`, `Sticker Dark Ink`), QR toggle, and one-tap `Share` / `Save Image` actions.

## Do's and Don'ts

- **Do** style every component with NativeWind (`className` utilities) and keep every source file ≤ 350 non-blank/non-comment LOC (splitting larger UI surfaces into focused subcomponents).
- **Do** reserve **Smash Coral** for primary action buttons so players find the next tap instantly.
- **Do** use `useThemeColors()` for Lucide icons, SVGs, `StatusBar`, `RefreshControl`, and Expo Router navigation styles.
- **Do** keep every touchable control `≥ 44×44pt` and test both Light and Dark modes at `360px`, `390px`, and `1280px`.
- **Don't** render content skeletons on the initial index/boot screen; always show the branded ESmash Boot Screen.
- **Don't** put essential Share Card text inside the top 13% or bottom 18% of a 9:16 Story Poster where Instagram/Facebook UI chrome covers it.
- **Don't** enable click-outside dismissal on time-critical `CourtCallModal` or `MatchConfirmModal` overlays.
