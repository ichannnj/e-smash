# Research & Standards Audit: Authentication, Password Recovery, and Account Management

**Date:** 2026-12-24  
**Scope:** Primary-source investigation of `@supabase/supabase-js` v2 auth & account APIs, OWASP / NIST SP 800-63B-4 security standards, and Expo / React Native cross-platform (iOS, Android, Web) implementation constraints for ESmash's authentication and account management upgrade.

---

## Executive Summary

Upgrading ESmash from Magic Link / Google OAuth only to full **Email + Password Sign Up, Login, Forgot/Reset Password, and Account/Profile Management** introduces several high-severity failure modes if implemented naively against `@supabase/supabase-js` (`^2.120.0`) with `flowType: "pkce"` and Expo (`~52.0.38`):

1. **Duplicate `signUp` Silent Enumeration Guard (`identities: []`):** When email confirmations are enabled, Supabase returns HTTP `200 OK` with an obfuscated user object whose `identities` array is empty (`data.user.identities.length === 0`) rather than throwing an error. Treating `error === null` as "new signup succeeded" misleads existing users; conversely, exposing "account exists" publicly breaks anti-enumeration rules.
2. **Cross-Device PKCE Recovery Failure:** Calling `resetPasswordForEmail` stores the PKCE `code_verifier` locally on the initiating device/browser. If the user opens the reset email on a different device (e.g., requests on Web, taps email on phone), `exchangeCodeForSession(code)` fails with a missing code verifier error. Using `{{ .TokenHash }}` in the email template + `verifyOtp({ token_hash, type: 'recovery' })` (or a 6-digit OTP code) avoids local-verifier lock-in and email-scanner pre-consumption.
3. **Bcrypt 72-Byte UTF-8 Truncation:** Supabase Auth (GoTrue) hashes passwords with `bcrypt`, which silently truncates inputs beyond **72 UTF-8 bytes** (not 72 characters). Client/server validation must measure UTF-8 byte length (or cap safely at 72 bytes / warn on multi-byte characters) while still honoring the NIST/OWASP minimum **64-character** passphrase support floor.
4. **Re-authentication Before Sensitive Changes (`reauthenticate()` vs. Password Check):** When Supabase **Secure password change** is enabled, `updateUser({ password })` fails with `reauthentication_needed` unless the session is fresh (<24h) or a `nonce` from `supabase.auth.reauthenticate()` (6-digit email/SMS OTP) is supplied. For email/password accounts, OWASP additionally recommends verifying the _current_ password before password/email changes, whereas OAuth-only users have no password and require `reauthenticate()` or adding a password via `updateUser({ password })`.
5. **Client Storage & ADR-0002 Account Deletion:** `expo-secure-store` is subject to native Keychain/Keystore payload limits (~2048 bytes on iOS), which full Supabase session JSONs routinely exceed. ESmash currently stores sessions in unencrypted `AsyncStorage` on native (`apps/mobile/src/lib/authStorage.ts`). Upgrading to `LargeSecureStore` (AES-256 key in `expo-secure-store`, ciphertext in `AsyncStorage`) or `expo-sqlite/localStorage` resolves both encryption and size limits. Account deletion **cannot** run from the client `anon` key—it must go through NestJS (`supabaseAdmin.auth.admin.deleteUser(id)` using `service_role`) alongside Prisma user/stats cleanup per ADR-0002.

---

## 1. Supabase Auth (`@supabase/supabase-js` v2) Primary Findings

### 1.1 Sign Up (`signUp`) & Duplicate-Email Anti-Enumeration

- **API Behavior ([Passwords Guide](https://supabase.com/docs/guides/auth/passwords), [JS Reference](https://supabase.com/docs/reference/javascript/introduction)):**
  `supabase.auth.signUp({ email, password, options: { emailRedirectTo, data } })` behaves differently depending on the project's **Confirm email** setting:
  - **Email confirmations enabled (default on hosted projects):**
    - For a brand-new email, Supabase creates an unconfirmed `auth.users` row, returns `data.user` with populated `identities` and `data.session === null`, and sends a confirmation email.
    - For an **already confirmed** email, Supabase intentionally prevents account enumeration by returning `200 OK` with an obfuscated `user` object containing an **empty `identities` array** (`data.user?.identities?.length === 0`) and `error === null`, without revealing whether the account exists.
  - **Email confirmations disabled:**
    - Calling `signUp()` with an already registered email returns an explicit error (`User already registered`), and a new signup immediately returns a live `data.session`.
- **Implementation Decision for ESmash:**
  - Keep **Email confirmations enabled** in production.
  - In UI messaging, follow OWASP anti-enumeration: show a uniform _"If this email is eligible, check your inbox to confirm or sign in"_ notice—or, if product UX prioritizes guiding returning users internally without leaking confirmation status, detect `data.user?.identities?.length === 0` carefully (noting that branching the UI message to _"Email already registered"_ re-introduces an enumeration oracle!).
  - Do **not** assume `signUp()` yields a `Session` when email confirmation is enabled; route to a "Check your email / Enter verification code" state.

### 1.2 Password Login (`signInWithPassword`) & Structured Error Codes

- **API Behavior ([Passwords Guide](https://supabase.com/docs/guides/auth/passwords), [JS Reference](https://supabase.com/docs/reference/javascript/introduction)):**
  `supabase.auth.signInWithPassword({ email: email.trim(), password })` returns `AuthError` / `AuthApiError` objects. Supabase recommends branching on `error.code` rather than `error.message` for stability across SDK/server versions:
  - `invalid_credentials`: Returned uniformly for **three** distinct cases so attackers cannot distinguish account state:
    1. Email does not exist.
    2. Password is incorrect.
    3. User originally signed up via OAuth (Google) or Magic Link and **has never set a password**.
  - `email_not_confirmed`: Credentials matched, but email verification is still pending. ESmash can offer a one-tap _"Resend confirmation email"_ action via `supabase.auth.resend({ type: 'signup', email })`.
  - HTTP `429` / rate-limit errors: Surface a friendly cooldown message.
- **UX Note for Existing ESmash Users:** Because existing ESmash accounts may be Google-only or Magic-Link-only (`apps/mobile/src/auth/session.ts`), `invalid_credentials` copy should neutrally remind users: _"Invalid email or password. If you usually sign in with Google or Magic Link, use that option or reset your password."_

### 1.3 Password Reset / Recovery with PKCE (`resetPasswordForEmail`)

- **Standard PKCE Flow vs. Cross-Device Reality ([Password Security & Auth](https://supabase.com/docs/guides/auth/passwords), [Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates)):**
  1. Client calls `supabase.auth.resetPasswordForEmail(email, { redirectTo })`.
  2. When `flowType: "pkce"` is configured (`apps/mobile/src/lib/supabase.ts`), Supabase stores a PKCE `code_verifier` in the client's `authStorage` and redirects the user back with `?code=...`.
  3. On `exchangeCodeForSession(code)`, Supabase validates `code` against the local `code_verifier` and fires `onAuthStateChange("PASSWORD_RECOVERY", session)`.
- **Critical Pitfall — Cross-Device & Email-Scanner Breakage:**
  - **Cross-device mismatch:** If a user requests a password reset in mobile Safari or desktop Web, and clicks the email link inside a native email client or the ESmash mobile app (or another device), `authStorage` on the target device does **not** hold the `code_verifier`. `exchangeCodeForSession` fails (`PKCE code verifier not found in storage` / missing session).
  - **Corporate/consumer email scanners:** Security scanners (e.g., Microsoft Defender Safe Links) pre-fetch URLs in emails, consuming single-use PKCE `code` or `ConfirmationURL` links before the user taps them.
- **Primary-Source Mitigations ([Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates), [Passwordless / OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless)):**
  1. **Use `token_hash` + `verifyOtp` (cross-device URLs):** Customize the **Reset Password** email template to send `token_hash={{ .TokenHash }}&type=recovery` (via a server/web confirm route or universal link). Calling `supabase.auth.verifyOtp({ token_hash, type: 'recovery' })` verifies directly against Supabase Auth **without** needing a local PKCE `code_verifier`.
  2. **Or use a 6-digit OTP code (`{{ .Token }}`):** Users enter the 6-digit recovery code inside the app (`verifyOtp({ email, token, type: 'recovery' })`). This is completely immune to both cross-device link mismatches and email-link pre-fetching scanners.
  - _Note on `PASSWORD_RECOVERY` event:_ When `verifyOtp({ type: 'recovery' })` or `exchangeCodeForSession` completes a recovery flow, the app must transition to an explicit **Set New Password** screen rather than dropping the user straight onto the home tabs.

### 1.4 Password Change, Email Change, and Re-authentication (`updateUser`, `reauthenticate`)

- **Password Change ([Passwords Guide](https://supabase.com/docs/guides/auth/passwords), [JS Reference](https://supabase.com/docs/reference/javascript/introduction)):**
  - `supabase.auth.updateUser({ password: newPassword })` updates the user's password.
  - When **Secure password change** is enabled in the Supabase Dashboard (_Authentication -> Providers -> Email_), sessions older than **24 hours** fail with `reauthentication_needed`.
  - **Nonce flow:** Call `await supabase.auth.reauthenticate()` (which sends a 6-digit OTP `nonce` to the user's verified email/phone), collect the 6-digit code, and submit `await supabase.auth.updateUser({ password: newPassword, nonce })`.
  - **Current-password check vs. `reauthenticate()`:** Calling `signInWithPassword({ email, password: currentPassword })` before `updateUser` satisfies OWASP's current-password requirement for passworded accounts (and refreshes the session), **but fails for OAuth-only / Magic-Link-only users** who do not yet have a password. Using `reauthenticate()` works uniformly for both passworded and OAuth-only users adding a password for the first time, while optionally prompting current password when a password identity exists.
- **Email Change ([Passwords Guide](https://supabase.com/docs/guides/auth/passwords), [Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates)):**
  - `supabase.auth.updateUser({ email: newEmail }, { emailRedirectTo })` initiates an email update.
  - **Double Confirmation (Secure Email Change — default enabled):** Supabase sends confirmation links to **both** the current (old) email address and the new email address. Both links must be confirmed before `auth.users.email` updates; intermediate redirects carry confirmation state before the final completion.
  - If an email-change callback uses `token_hash` + `type=email_change`, `verifyOtp({ token_hash, type: 'email_change' })` completes verification.

### 1.5 Session Revocation After Password Change & Sign-Out Scopes (`signOut`)

- **Automatic Revocation on Password Mutation ([Sessions Guide](https://supabase.com/docs/guides/auth/sessions), [Supabase Auth / GoTrue](https://github.com/supabase/auth)):**
  - Updating a password via `updateUser({ password })` revokes refresh tokens for **all other active sessions** in the same database transaction while keeping the active updating session (or requiring fresh sign-in in recovery flows).
- **Explicit Session Scopes (`signOut({ scope })`) ([Sessions Guide](https://supabase.com/docs/guides/auth/sessions)):**
  - `scope: 'local'` — Terminates only the current device's session (currently used in `apps/mobile/src/auth/session.ts`).
  - `scope: 'others'` — Terminates all _other_ sessions/devices while keeping the current session signed in (ideal for a _"Sign out other devices"_ security button).
  - `scope: 'global'` (default in `supabase-js`) — Terminates **all** sessions for the user across every device (ideal for _"Sign out everywhere"_).
- **JWT Access Token Expiry Caveat ([Sessions Guide](https://supabase.com/docs/guides/auth/sessions)):**
  - Revoking refresh tokens prevents other devices from refreshing, **but already-issued JWT access tokens remain cryptographically valid until their `exp` claim expires** unless the backend validates session IDs or revokes/shortens JWT lifetimes (default Supabase JWT expiry is typically 1 hour; shorter lifetimes such as 5–15 minutes tighten the revocation window).

### 1.6 Account Deletion (`auth.admin.deleteUser`)

- **Server-Only Privilege ([Users Guide](https://supabase.com/docs/guides/auth/users)):**
  - Client SDKs using the `anon` key **cannot** delete a user. Attempting to expose `service_role` in Expo/web bundles would bypass all Postgres RLS policies.
  - Deletion must run on a trusted backend via `supabaseAdmin.auth.admin.deleteUser(userId)` using `SUPABASE_SERVICE_ROLE_KEY`.
- **ESmash ADR-0002 Alignment:**
  - All domain writes in ESmash must go through NestJS + Prisma (never client-direct PostgREST or ad-hoc client mutations). Therefore, account deletion should be exposed as an authenticated NestJS endpoint (e.g., `DELETE /auth/me`) that:
    1. Enforces recent re-authentication (e.g., fresh JWT `iat` / `auth_time` or `reauthenticate` verification / password confirmation).
    2. Handles domain data cleanup/anonymization in Prisma inside a transaction (e.g., preserving historical `Match` / `HeadToHead` integrity by anonymizing or cascading non-shared records, removing active `RoomParticipant` / `ClubMember` entries, and clearing Redis leaderboard/queue entries if applicable).
    3. Calls `supabaseAdmin.auth.admin.deleteUser(supabaseAuthId)` (with `shouldSoftDelete` considered only if legal/audit retention is required, otherwise hard delete).

### 1.7 Google OAuth + Email/Password Identity Linking

- **Automatic vs. Manual Linking ([Identity Linking Guide](https://supabase.com/docs/guides/auth/identity-linking)):**
  - **Automatic Linking (default):** When a user signs in via Google OAuth with a verified email matching an existing email/password user, Supabase automatically links the identities into a single `auth.users` row (and strips conflicting unverified identities to prevent pre-account takeover attacks).
  - **Manual Linking (`linkIdentity` / `unlinkIdentity`):** Requires _Manual linking_ enabled in Supabase Auth settings. An already authenticated user can call `supabase.auth.linkIdentity({ provider: 'google' })`, inspect linked providers via `getUserIdentities()`, and detach one via `unlinkIdentity(identity)` (provided another sign-in method remains).
  - **Adding a Password to a Google-Only User ([Passwords Guide](https://supabase.com/docs/guides/auth/passwords)):** While signed in via Google, calling `supabase.auth.updateUser({ password })` attaches an email/password credential to the existing user without creating a duplicate account.

### 1.8 Password Hashing & Leaked Password Protection (HIBP)

- **Bcrypt 72-Byte Limit ([Password Security](https://supabase.com/docs/guides/auth/password-security)):**
  - Supabase Auth hashes passwords with `bcrypt`, which silently ignores/truncates input beyond **72 bytes** in UTF-8. Multi-byte characters (emojis, accented/CJK characters) consume 2–4 bytes each, reaching 72 bytes in fewer than 72 characters.
  - Validation should enforce a max byte length of **72 UTF-8 bytes** (`new TextEncoder().encode(password).length <= 72`) or explicitly inform users rather than silently truncating.
- **Breached Password Protection (HIBP) ([Password Security](https://supabase.com/docs/guides/auth/password-security)):**
  - Supabase integrates with the **Have I Been Pwned (HIBP)** Pwned Passwords API (configurable on Pro plans and above) to reject leaked passwords during sign-up, password change, and reset.

---

## 2. Industry Security Standards (OWASP & NIST SP 800-63B-4)

| Domain                                    | Primary Standard Requirement                                                                                                                                                                                                                                                                                                                                                                   | Concrete ESmash Policy                                                                                                                                                                                                                                                                                                                                                                    |
| :---------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Minimum Password Length**               | **NIST SP 800-63B-4** (finalized July 2025): **8 chars** min when MFA is used; **15 chars** min when password is the sole factor ([SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)). **OWASP Authentication Cheat Sheet**: min **8 chars** with MFA, **15 chars** without MFA ([OWASP Auth CS](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)). | Enforce at least **8 characters** minimum (or **12–15 characters** if single-factor password login without MFA is the primary posture; document exact choice cleanly in UX copy). Never allow <8 characters.                                                                                                                                                                              |
| **Maximum Password Length & Characters**  | **NIST SP 800-63B-4** & **OWASP Auth CS**: Accept **at least 64 characters**, all printable ASCII, spaces, and Unicode; allow **paste** and password managers ([SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html), [OWASP Auth CS](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)).                                                               | Support **64–72 UTF-8 bytes** (matching bcrypt's 72-byte hard ceiling without silently truncating). Allow spaces, Unicode, and paste.                                                                                                                                                                                                                                                     |
| **Complexity / Composition & Expiration** | **NIST SP 800-63B-4** & **OWASP Auth CS**: Arbitrary composition rules (forcing upper/lower/digit/symbol) and forced periodic rotation are **prohibited / discouraged** ([SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html), [OWASP Auth CS](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)).                                                     | Do **not** enforce rigid character-class rules. Screen against breached/common passwords (Supabase HIBP + basic weak-password blocklist / strength indicator). Never expire passwords periodically.                                                                                                                                                                                       |
| **Password Visibility Toggle**            | **NIST SP 800-63B** & **OWASP ASVS**: Offer an option to temporarily display the entered password rather than permanently masking it ([SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html), [OWASP ASVS](https://github.com/OWASP/ASVS)).                                                                                                                                              | Provide an accessible "Show / Hide password" toggle on Sign Up, Login, Reset Password, and Change Password inputs.                                                                                                                                                                                                                                                                        |
| **Anti-Enumeration**                      | **OWASP Auth CS** & **Forgot Password CS**: Login, signup, and forgot-password endpoints must return uniform generic messages and avoid observable timing differences ([OWASP Forgot Password CS](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [OWASP Auth CS](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)).          | Login: single generic error for wrong password / missing email / OAuth-only. Forgot Password: always return _"If an account exists for that email, we've sent reset instructions."_ Sign Up: handle `identities: []` safely without leaking account existence.                                                                                                                            |
| **Re-Authentication & Sensitive Actions** | **OWASP ASVS** & **Auth CS**: Require fresh authentication / current credential verification before changing password, changing email, or deleting account ([OWASP Auth CS](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)).                                         | Require `reauthenticate()` nonce (when session >24h / Secure Password Change enabled) or current password verification before password change, email change, and `DELETE /auth/me`.                                                                                                                                                                                                       |
| **Session Invalidation**                  | **OWASP Session Management CS**: Invalidate all prior active sessions on password change/reset, and regenerate session identifiers on login ([OWASP Session CS](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)).                                                                                                                                          | Rely on Supabase's automatic other-session revocation on password change/reset, expose explicit _"Sign out other devices"_ (`scope: 'others'`) and _"Sign out everywhere"_ (`scope: 'global'`), and keep JWT access-token TTL tight.                                                                                                                                                      |
| **Username & Display Name Validation**    | **OWASP Input Validation CS** & **Auth CS**: Canonicalize inputs _before_ validation/lookup; store canonical form for uniqueness; block reserved identifiers ([OWASP Input Validation CS](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html), [OWASP Auth CS](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)).                 | Normalize `username` (trim, Unicode NFC, lowercase canonical key for uniqueness, preserve or lowercase display handle per product rule, enforce strict allowlist `[a-z0-9_]` 3–24 chars) + block reserved words (`admin`, `support`, `system`, `esmash`, `root`, `api`, `auth`, `mod`, etc.). Canonicalize `displayName` (trim, collapse control chars, Unicode NFC, length bounds 1–40). |
| **Account Deletion & IDOR**               | **OWASP ASVS**: Enforce strict ownership checks (never trust client-supplied `userId`), require re-authentication, and purge/de-identify PII per retention policy ([OWASP ASVS](https://github.com/OWASP/ASVS)).                                                                                                                                                                               | Derive target user strictly from verified JWT (`@CurrentAuthUser()`), never from request body/params. Require explicit confirmation + fresh auth before invoking `DELETE /auth/me`.                                                                                                                                                                                                       |

---

## 3. Expo, React Native, and Web Implementation Standards

### 3.1 Session Storage: `expo-secure-store` 2048-Byte Limit vs. `LargeSecureStore` & `expo-sqlite`

- **The Constraint ([Expo SecureStore Docs](https://docs.expo.dev/versions/latest/sdk/securestore/)):**
  `expo-secure-store` uses iOS Keychain and Android Keystore. Expo notes that underlying native platforms reject oversized values—historically **2048 bytes** on iOS. Full Supabase `Session` JSON payloads (access JWT + refresh token + OAuth `user_metadata` / `identities`) routinely exceed 2 KB, causing silent failures or native exceptions.
- **Two Official Supabase + Expo Patterns ([Supabase Expo Tutorial](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)):**
  1. **`LargeSecureStore` (Encrypted Hybrid Pattern):** Generate a random 256-bit AES key via `react-native-get-random-values`, store **only the key** in `expo-secure-store`, and store the AES-encrypted session ciphertext (`aes-js`) in `AsyncStorage`. Delete both entries on `removeItem`.
  2. **`expo-sqlite/localStorage/install`:** Official recent Supabase Expo quickstart uses `expo-sqlite`'s `localStorage` polyfill on native (no 2048-byte limit, synchronous initialization), though note that SQLite storage is **not hardware-keystore encrypted** at the key-value level unless SQLCipher/OS full-disk encryption is relied upon—making `LargeSecureStore` stronger for sensitive refresh tokens on rooted/jailbroken devices.
- **ESmash Recommendation:** Replace the current plaintext `AsyncStorage` native adapter in `apps/mobile/src/lib/authStorage.ts` with `LargeSecureStore` (on iOS/Android) while keeping `localStorage` on Web (or migrating Web to HttpOnly cookies only if moving auth to an SSR proxy, though static Expo Web output uses client storage).

### 3.2 Native & Web Password Manager Autofill (`TextInput`)

Per the official [React Native `TextInput` documentation](https://reactnative.dev/docs/textinput):

- **`textContentType` (iOS) takes precedence over `autoComplete` on iOS** when both are set; align them cleanly rather than mixing mismatched semantics.
- **Always disable auto-capitalization and auto-correction** on email and password inputs (`autoCapitalize="none"`, `autoCorrect={false}`).
- **Recommended Cross-Platform Prop Matrix:**

| Field Role                                  | `secureTextEntry` | `autoComplete` (Android / Web / iOS fallback) | `textContentType` (iOS Keychain)   | `importantForAutofill` (Android) |
| :------------------------------------------ | :---------------- | :-------------------------------------------- | :--------------------------------- | :------------------------------- |
| **Email (Login / Sign Up / Reset)**         | `false`           | `"email"` (or `"username"` for login forms)   | `"emailAddress"` (or `"username"`) | `"yes"`                          |
| **Current / Login Password**                | `!showPassword`   | `"current-password"` / `"password"`           | `"password"`                       | `"yes"`                          |
| **New Password (Sign Up / Reset / Change)** | `!showPassword`   | `"new-password"`                              | `"newPassword"`                    | `"yes"`                          |
| **6-Digit OTP / Nonce Code**                | `false`           | `"one-time-code"`                             | `"oneTimeCode"`                    | `"yes"`                          |

- **Autofill Caveat with Visibility Toggle:** Toggling `secureTextEntry` dynamically on iOS can occasionally reset cursor or dismiss Keychain suggestions if not tested carefully; verify iOS Keychain & Android Autofill behavior on physical devices when toggling visibility.

### 3.3 Deep Linking, Universal Links / App Links, and Expo Router

Per [Expo Linking Guide](https://docs.expo.dev/linking/into-your-app/) and [Expo Router Native Intent](https://docs.expo.dev/router/advanced/native-intent/):

- **Custom Scheme vs. Universal/App Links:** Custom schemes (`esmash://auth/callback`) work in development builds (`npx uri-scheme`) and local testing, **but**:
  - In **Expo Go**, custom schemes behave inconsistently.
  - Across **Web <-> Mobile** email links, `https://` **Universal Links (iOS `associatedDomains`)** and **App Links (Android `intentFilters` with `autoVerify: true`)** allow the exact same HTTPS link in a confirmation/recovery email to open the installed native app directly or fall back gracefully to the Web callback route if the app isn't installed.
- **Cold-Start & In-App Interception:** Ensure both `Linking.getInitialURL()` (cold start) and `Linking.addEventListener('url', ...)` (warm start)—or Expo Router's route matching + `+native-intent.tsx`—route auth callbacks idempotently without double-exchanging single-use codes (`lastCallback` deduplication in `apps/mobile/src/auth/session.ts` already guards against this!).

---

## 4. Current ESmash Codebase Gap Analysis

Direct inspection of `apps/mobile/src/lib/supabase.ts`, `apps/mobile/src/lib/authStorage.ts`, `apps/mobile/src/auth/session.ts`, `apps/mobile/app/auth/callback.tsx`, `apps/mobile/app.json`, `apps/api/prisma/schema.prisma`, and `apps/api/src/auth/auth.service.ts` shows:

1. **Token Storage (`apps/mobile/src/lib/authStorage.ts`):** Native currently stores Supabase refresh/access tokens in **unencrypted `AsyncStorage`**. Should upgrade to `LargeSecureStore` (`expo-secure-store` key + AES-encrypted `AsyncStorage`).
2. **Recovery Routing (`apps/mobile/app/auth/callback.tsx` & `apps/mobile/src/auth/session.ts`):** `exchangeCallback` already supports both `?code=` (`exchangeCodeForSession`) and `token_hash` + `type` (`verifyOtp`), and `onAuthStateChange` forwards the `event` string. However, `callback.tsx` redirects any `status === "ready"` straight to `/(tabs)` without intercepting `PASSWORD_RECOVERY` or `type === "recovery"` to route to a **Set New Password** screen.
3. **Deep Linking (`apps/mobile/app.json`):** Only `"scheme": "esmash"` is configured; no `associatedDomains` (iOS Universal Links) or Android `intentFilters` (`autoVerify: true`) exist yet.
4. **Username Canonicalization (`apps/api/prisma/schema.prisma` & `apps/api/src/auth/auth.service.ts`):** `User.username` has a case-sensitive `@unique` constraint in PostgreSQL, and `onboardUser` inserts `dto.username` without lowercasing/canonicalizing, NFC normalizing, or checking reserved usernames—meaning `"Marco"` and `"marco"` would currently be treated as distinct usernames.
5. **Missing Account Endpoints (`apps/api/src/auth/auth.controller.ts`):** No `PATCH /auth/me` (profile editing: `displayName`, `username`, `skillTier`, `avatarUrl`) and no `DELETE /auth/me` (server-side `supabaseAdmin.auth.admin.deleteUser` + Prisma transaction cleanup) exist yet.

---

## 5. Recommended Implementation Blueprint for ESmash

1. **Sign Up & Login:**
   - Implement `signUpWithPassword`, `signInWithPassword`, and `resendConfirmationEmail` in `apps/mobile/src/auth/session.ts`.
   - Enforce client + shared-contract password rules: **8–15+ char minimum** (pick 8+ or 12+ consistently; recommend **12+ or 15+ chars** if single-factor password auth is offered without mandatory MFA, or **8+ chars** minimum with HIBP enabled), **max 72 UTF-8 bytes**, no arbitrary symbol/uppercase mandates, password visibility toggle, and paste allowed.
   - Branch login errors on `error.code` (`invalid_credentials`, `email_not_confirmed`, rate limit) with uniform anti-enumeration copy; check `data.user?.identities?.length === 0` on `signUp` without leaking registration state.
2. **Forgot / Reset Password (Cross-Device Safe):**
   - Prefer **6-digit OTP recovery (`{{ .Token }}`)** or **`{{ .TokenHash }}` + `type=recovery`** via an HTTPS Universal Link / web confirm route calling `verifyOtp({ token_hash, type: 'recovery' })` instead of relying solely on client-local PKCE `code_verifier`.
   - Intercept `PASSWORD_RECOVERY` (and `type === 'recovery'`) to route into a dedicated Reset Password screen calling `updateUser({ password })`.
3. **Profile & Account Management:**
   - **Profile editing (`PATCH /auth/me`):** Update `displayName`, `username` (canonicalized lowercase + reserved-word check + case-insensitive uniqueness), `skillTier`, `avatarUrl` through NestJS + Prisma per ADR-0002.
   - **Change Password:** Verify current password (if user has a password identity) OR trigger `reauthenticate()` 6-digit nonce when `reauthentication_needed` is returned (including OAuth-only users setting a first password) -> `updateUser({ password, nonce })`.
   - **Change Email:** Call `updateUser({ email }, { emailRedirectTo })`, clearly explaining Supabase's double-confirmation emails (old + new inbox) in the UI.
   - **Session Controls:** Expose _"Sign out other devices"_ (`signOut({ scope: 'others' })`) and _"Sign out everywhere"_ (`signOut({ scope: 'global' })`).
   - **Delete Account (`DELETE /auth/me`):** Require explicit confirmation + fresh re-authentication, clean up/anonymize Prisma domain records atomically, and call `supabaseAdmin.auth.admin.deleteUser(supabaseAuthId)` server-side.
4. **Mobile Hardening:**
   - Migrate `apps/mobile/src/lib/authStorage.ts` on native to `LargeSecureStore`.
   - Add proper `autoComplete`, `textContentType`, `importantForAutofill`, `autoCapitalize="none"`, and `autoCorrect={false}` props to all auth inputs.

---

## Sources

- **Supabase Documentation:**
  - [Password-based Auth](https://supabase.com/docs/guides/auth/passwords)
  - [Password Security & HIBP](https://supabase.com/docs/guides/auth/password-security)
  - [Identity Linking](https://supabase.com/docs/guides/auth/identity-linking)
  - [User Sessions & Sign-Out Scopes](https://supabase.com/docs/guides/auth/sessions)
  - [Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates)
  - [Passwordless Email Login (Magic Link / OTP)](https://supabase.com/docs/guides/auth/auth-email-passwordless)
  - [Users & Admin Deletion](https://supabase.com/docs/guides/auth/users)
  - [Supabase JavaScript Client Reference](https://supabase.com/docs/reference/javascript/introduction)
  - [Supabase + Expo React Native Tutorial (`LargeSecureStore` / `localStorage`)](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)
  - [Supabase Auth (GoTrue) Source Repository](https://github.com/supabase/auth)
- **Security Standards (OWASP & NIST):**
  - [NIST SP 800-63B-4: Digital Identity Guidelines — Authentication and Authenticator Management (July 2025)](https://pages.nist.gov/800-63-4/sp800-63b.html)
  - [NIST SP 800-63B (Revision 3 Archive)](https://pages.nist.gov/800-63-3/sp800-63b.html)
  - [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
  - [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
  - [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
  - [OWASP Input Validation Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html)
  - [OWASP Application Security Verification Standard (ASVS)](https://owasp.org/www-project-application-security-verification-standard/) ([GitHub OWASP/ASVS](https://github.com/OWASP/ASVS))
- **Expo & React Native Documentation:**
  - [Expo SecureStore SDK](https://docs.expo.dev/versions/latest/sdk/securestore/)
  - [Expo Linking Into Your App](https://docs.expo.dev/linking/into-your-app/)
  - [Expo Router Native Intent (`+native-intent.tsx`)](https://docs.expo.dev/router/advanced/native-intent/)
  - [React Native `TextInput` Reference](https://reactnative.dev/docs/textinput)
- **ESmash Codebase Sources:**
  - `apps/mobile/src/lib/supabase.ts`, `apps/mobile/src/lib/authStorage.ts`, `apps/mobile/src/auth/session.ts`, `apps/mobile/src/auth/callback.ts`, `apps/mobile/app/auth/callback.tsx`, `apps/mobile/app.json`, `apps/api/src/auth/auth.controller.ts`, `apps/api/src/auth/auth.service.ts`, `apps/api/prisma/schema.prisma`.
