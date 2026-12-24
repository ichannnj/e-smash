# Production Auth Runbook

This runbook covers Supabase Auth for the NestJS API, Expo Web, and the native
`esmash://` app. Clients read JWTs from Supabase Auth and write all application
data through the NestJS API (ADR-0002).

## 1. API (Render web service / NestJS)

Required production variables:

| Variable                      | Value                                                                     |
| ----------------------------- | ------------------------------------------------------------------------- |
| `NODE_ENV`                    | `production`                                                              |
| `SUPABASE_URL`                | `https://<project-ref>.supabase.co`                                       |
| `SUPABASE_JWT_SECRET`         | Legacy symmetric JWT secret, only if the project still signs HS256 tokens |
| `DATABASE_URL` / `DIRECT_URL` | Render PostgreSQL connection strings                                      |
| `REDIS_URL`                   | Render Redis connection string                                            |

Set at least one of `SUPABASE_URL` or `SUPABASE_JWT_SECRET`. The API refuses to
start in production when both are missing. Modern Supabase projects should use
`SUPABASE_URL`: the API fetches and caches
`<SUPABASE_URL>/auth/v1/.well-known/jwks.json` and verifies ES256/RS256 tokens.
If both are set, HS256 tokens signed with the secret and asymmetric tokens from
JWKS are accepted.

Do not add a hardcoded JWT secret to production. Local development and E2E tests
must provide their own `SUPABASE_JWT_SECRET`; the dev-token endpoint is disabled
outside `NODE_ENV=development`.

## 2. Web build (Render static site and CI export)

These values are embedded at build time. Set them on the Render web service before
building; for the GitHub Actions export/EAS job, set them as repository variables
(`EXPO_PUBLIC_SUPABASE_ANON_KEY` may be a secret):

| Variable                        | Value                                                         |
| ------------------------------- | ------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`           | `https://<api-host>`                                          |
| `EXPO_PUBLIC_SUPABASE_URL`      | `https://<project-ref>.supabase.co`                           |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon or publishable key (never the service-role key) |
| `EXPO_PUBLIC_ENABLE_DEV_AUTH`   | unset or `false`                                              |

The Supabase anon/publishable key is safe to ship in a client bundle. Never expose
the service-role key. Dev Quick-Switch is hidden in production builds unless
`EXPO_PUBLIC_ENABLE_DEV_AUTH=true` is set explicitly.

Expo static export writes the callback route to `dist-web/auth/callback.html`. If
Render does not resolve clean URLs to `.html` files automatically, add a rewrite
from `/auth/callback` to `/auth/callback.html`. CI checks that this file exists
after `expo export --platform web`.

## 3. Supabase Auth settings

In **Authentication → URL Configuration**:

- **Site URL:** `https://e-smash.onrender.com`
- **Redirect URLs** (add all environments in use):
  - `https://e-smash.onrender.com/auth/callback`
  - `https://<staging-or-preview-host>/auth/callback`
  - `http://localhost:8081/auth/callback`
  - `esmash://auth/callback`

In **Authentication → Providers → Google**:

1. Enable Google.
2. Create a Google Cloud OAuth 2.0 Web Client.
3. Add the Supabase callback URL as an authorised redirect URI:
   `https://<project-ref>.supabase.co/auth/v1/callback`.
4. Paste the Google Client ID and Client Secret into the Supabase Google provider.
5. Add the production web origin to the Google OAuth consent screen's authorised
   origins if required by the project configuration.

For **Magic Link / email OTP**:

- Confirm email sign-in is enabled under Authentication → Providers → Email.
- The Magic Link email template must include both the confirmation link and
  `{{ .Token }}` if players should be able to type the six-digit code inline.
  Without `{{ .Token }}`, only the link flow is available.
- Keep the OTP expiry aligned with the client's expected magic-link window.

Native builds must use the `esmash` scheme from `apps/mobile/app.json`. The native
Google flow opens Supabase in an auth browser session and returns to
`esmash://auth/callback`; the app exchanges the PKCE code using the verifier stored
in the device's persistent storage.

## 4. Deployment order

1. Deploy the API with dual-algorithm verification first. It accepts both existing
   HS256 tokens and new JWKS tokens, so there is no forced sign-out.
2. Deploy the web/native client with Supabase public env vars configured.
3. Verify the flows below before promoting the branch.

## 5. Production smoke checklist

- Open `https://e-smash.onrender.com/login` in a private browsing window.
- Confirm **Dev Quick-Switch (Local)** is not rendered.
- Send a magic link, confirm the "Check your email" panel, resend cooldown, and
  complete sign-in via both the link and the six-digit code.
- Complete Google sign-in on web and on a native build.
- Hard-refresh `/`, `/profile`, `/club/<id>`, and `/room/<id>`; the session should
  hydrate without flashing the login form. A signed-out deep link should land on
  Login after hydration.
- Let an access token expire and perform an action; the client should refresh once
  and retry without signing out.
- Temporarily stop the API or wait through a cold start; `/auth/me` should show a
  retry screen, never Onboarding.
- Join a `PRIVATE` room with a valid session and confirm Socket.IO authorises it;
  a tampered or missing token must be rejected.
- Submit a duplicate username during Onboarding and confirm the inline 409 error.
- Sign out, then sign in as a different player and confirm no cached rooms, scores,
  or socket connection from the previous account remain.
