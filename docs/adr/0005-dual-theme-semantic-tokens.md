# ADR-0005: Dual-Theme Semantic Token Architecture (Light & Dark Modes)

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

`apps/mobile/` currently defines a dark-only palette (`court.*` hex literals in `tailwind.config.js` and a static JS mirror in `src/lib/theme.ts`) and uses hardcoded `text-white` across screens and modals. Supporting Light Mode (`Crisp Court Chalk`), Dark Mode (`Deep Court Night`), and a "2 harmonious + 1 contrasting CTA" triad (`Court Emerald` + `Shuttle Volt` + `Smash Coral`) across iOS, Android, and Web requires theme switches to propagate consistently to NativeWind utility classes, SVGs (`react-native-svg`), Lucide icons, `StatusBar`, `RefreshControl`, and Expo Router `Stack` / `Tabs` chrome without duplicating component trees.

## Decision

1. **CSS Custom Property Semantic Tokens:** Define semantic color variables (`--court-bg`, `--court-surface`, `--court-text`, `--court-cta`, etc.) in `global.css` for `:root` (Light) and `.dark` (Dark), mapped into `tailwind.config.js` `theme.extend.colors.court` with NativeWind v4 `darkMode: "class"`.
2. **Explicitly Composed Dual Themes:** Light and Dark palettes are authored independently to satisfy WCAG 2.2 AA contrast (≥ 4.5:1 normal text, ≥ 3:1 large text & UI controls) in both modes rather than mechanically inverting hex values.
3. **2 Harmonious + 1 Contrasting CTA Rule:** Reserve the contrasting **Smash Coral** token strictly for primary action buttons/CTAs (`cta` / `cta-pressed` / `on-cta`), keeping harmonious **Court Emerald** and **Shuttle Volt** for brand identity, highlights, and selection, and keeping semantic `success`, `warning`, and `danger` hues distinct.
4. **Reactive JS Token Hook & Local Persistence (Dark-First Default):** Provide a reactive theme hook (`useThemeColors()`) backed by a persisted Zustand/AsyncStorage preference (`dark` | `light` | `system`, defaulting to `dark` — including the pre-hydration `BootScreen` and native fallback — so night-court and dim-gym sessions never flash bright light screens on first launch) synced with NativeWind's `colorScheme.set(...)` so imperative native props (`StatusBar`, `RefreshControl`, SVG fills, icons, navigation chrome) update reactively alongside Tailwind classes. Players can still switch to `Light` (`Crisp Court Chalk`) or `System` anytime in Profile or the desktop navbar.

## Considered Options

- **Tailwind `dark:` prefix on every class (`bg-white dark:bg-court-bg text-slate-900 dark:text-white`):** Rejected because it doubles class verbosity across 40+ files, invites dark/light drift on new screens, and still requires a separate JS color bridge for SVGs and native props.
- **Static React Context inline styles only:** Rejected because it violates ESmash Invariant #6 (Always NativeWind).
- **Defaulting to `"system"` theme:** Initially shipped in v1, then replaced by `"dark"` default because most badminton sessions happen in evening/indoor courts and players expect ESmash's floodlit `Deep Court Night` identity immediately on launch.

## Consequences

- Screens consume role-based classes (`bg-court-bg`, `bg-court-surface`, `text-court-ink`, `bg-court-cta`) once and automatically adapt to Light and Dark modes.
- Migrating existing hardcoded `text-white` and static `courtColors.*` references is a bounded expand–contract sweep across `apps/mobile/`.
