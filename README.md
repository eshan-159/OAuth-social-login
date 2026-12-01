# OAuth Social Login

[![ci](https://github.com/eshan-159/OAuth-social-login/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/eshan-159/OAuth-social-login/actions/workflows/ci.yml)

Sign-in with **Google** and **GitHub**. The backend is TypeScript/Express with PostgreSQL and the
frontend is Next.js (app router). The server runs the OAuth 2.0 authorization-code flow with PKCE.
It creates a local user, or links the provider to an existing user when the provider confirms the
email is verified. It then issues a short-lived JWT access token and a rotating refresh token, both
in httpOnly cookies.

## Features

- Google (OpenID Connect userinfo) and GitHub (only the primary, verified email is used)
- Authorization code + PKCE (S256). The `state` and `code_verifier` are kept in 10-minute httpOnly cookies, and `state` is checked with a constant-time compare.
- Account linking by verified email: one user can have several providers
- 15-minute HS256 access token (issuer and audience are checked), sent in a cookie or as a `Bearer` header
- Opaque refresh tokens. Only their SHA-256 hash is stored. They rotate on every use, and if an old token is used again, its whole family is revoked.
- CSRF protection on state-changing routes (double-submit token plus an Origin allow-list)
- Logout revokes the refresh-token family
- helmet, strict CORS from config, and rate limits (a global limit plus a stricter `/auth` limit)
- The env is validated with zod at startup; the process exits if any required secret is missing or too short
- Structured logs (pino) that redact cookies, auth headers and tokens
- Next.js pages: login, auth callback, dashboard, profile (shows connected providers)

## Security design

| Concern | How it is handled | Code |
|---|---|---|
| Code interception | PKCE S256. The verifier is 32 random bytes in base64url, and the challenge is `BASE64URL(SHA256(verifier))`, checked against the RFC 7636 test vector. | `server/src/services/pkce.ts` |
| Login CSRF / injected codes | Random `state` is kept in an httpOnly, `SameSite=Lax`, `Path=/auth` cookie for 10 minutes and compared with `crypto.timingSafeEqual`. The state and verifier cookies are cleared on callback. | `controllers/auth.controller.ts` |
| Account takeover through linking | A provider login is linked to an existing user only when the provider says the email is verified (Google `email_verified`, GitHub primary+verified). It runs in a transaction on a case-insensitive unique email index. | `services/users.service.ts` |
| Cookie theft / XSS | `access_token` is httpOnly and `SameSite=Lax`. `refresh_token` is httpOnly, `SameSite=Strict` and scoped to `Path=/auth`. Both get `Secure` when `COOKIE_SECURE=true`. | `services/cookies.ts` |
| Refresh token theft | The DB stores only SHA-256 hashes. Each use rotates the token (`revoked=true`, `replaced_by=<new id>`) inside `SELECT … FOR UPDATE`. If a revoked token is presented again, every token in its `family_id` is revoked. | `services/tokens.service.ts` |
| CSRF on POST routes | `GET /auth/csrf` returns a token in the body and in a cookie. `POST /auth/refresh` and `POST /auth/logout` require a matching `X-CSRF-Token` header, and any `Origin` header must be in `CORS_ORIGINS`. | `middleware/csrf.ts` |
| Brute force / abuse | `express-rate-limit`: `RATE_LIMIT_MAX` requests per window overall, and `RATE_LIMIT_AUTH_MAX` on `/auth/*` | `app.ts` |
| Secrets in logs | pino redacts `cookie`, `authorization`, `set-cookie`, `x-csrf-token`, and any `*token*`, `code_verifier` or `client_secret` fields | `logger.ts` |
| Misconfiguration | zod schema. The server will not start without the OAuth secrets or with a `JWT_ACCESS_SECRET` under 32 characters, and in production it refuses the placeholder secret. | `config.ts` |

Known limitation: logout revokes the refresh tokens, but an access token that was already issued
stays valid until it expires (15 minutes by default).

## Project layout

```
server/src/
  config.ts            env schema (zod)
  db/                  pg pool, transaction helper, migration runner
  services/            pkce, providers/{google,github}, users, tokens, cookies
  controllers/         auth, user
  routes/              route table
  middleware/          requireAuth, csrf, error
  app.ts               createApp({ env, pool, logger, providers })
  index.ts             loads env, listens
server/tests/          vitest + supertest + msw
db/migrations/         SQL migrations (the only schema source)
client/src/            Next.js app router (login, auth/callback, dashboard, profile)
```

## Setup

### 1. Create the OAuth apps

**Google:** in Google Cloud Console, go to *APIs & Services → Credentials → Create credentials →
OAuth client ID* and choose *Web application*.
- Authorized redirect URI: `http://localhost:4000/auth/google/callback`
- Scopes used: `openid email profile`

**GitHub:** go to *Settings → Developer settings → OAuth Apps → New OAuth App*.
- Homepage URL: `http://localhost:3000`
- Authorization callback URL: `http://localhost:4000/auth/github/callback`
- Scopes requested: `read:user user:email`

### 2. Environment

```bash
cp .env.example .env
# set GOOGLE_*/GITHUB_* and a real JWT_ACCESS_SECRET (openssl rand -base64 48)
```

| Variable | Purpose |
|---|---|
| `SERVER_URL`, `CLIENT_URL` | Public URLs (callbacks are `${SERVER_URL}/auth/<provider>/callback`) |
| `CORS_ORIGINS` | Comma-separated allowed browser origins (default `CLIENT_URL`) |
| `DATABASE_URL` | Postgres connection string |
| `JWT_ACCESS_SECRET` | HS256 secret, ≥ 32 chars |
| `ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TOKEN_TTL_SECONDS` | Token lifetimes (900 s / 7 days) |
| `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET` | OAuth app credentials |
| `COOKIE_SECURE` | `true` behind HTTPS |
| `TRUST_PROXY` | `true` behind a reverse proxy (correct client IPs for rate limiting) |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `RATE_LIMIT_AUTH_MAX` | Rate limits |

## Run with Docker

```bash
cp .env.example .env
docker compose up --build
```

This starts Postgres, runs the migrations (a one-shot `migrate` service), then starts the server on
http://localhost:4000 and the client on http://localhost:3000. With the placeholder credentials the
stack boots and `/health` works. To actually log in, you need real Google/GitHub credentials in `.env`.

## Run locally (without Docker)

```bash
# Postgres must be running and DATABASE_URL set in .env
cd server && npm ci && npm run migrate && npm run dev
cd client && npm ci && npm run dev
```

## Tests

The tests run against a real Postgres database. Provider HTTP calls are mocked with msw, so no network is used.

```bash
docker run -d --name oauth-test-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=oauth_test -p 54329:5432 postgres:16-alpine
cd server
npm test                 # uses TEST_DATABASE_URL, default postgres://postgres:postgres@localhost:54329/oauth_test
npx tsc --noEmit && npm run lint
```

What the tests cover: the PKCE RFC 7636 vector, the start redirect (S256 parameters, cookie flags),
a mismatched or missing state being rejected, a successful Google and GitHub callback with mocked
token and user endpoints (including that the `code_verifier` is sent), unverified emails being
rejected, account linking across providers, refresh rotation, reuse of an old refresh token revoking
the whole family, logout revocation, CSRF token and Origin checks, protected routes rejecting a
missing, expired or forged token, the rate limiter returning 429, CORS and helmet headers, env
validation, and log redaction.

## API reference

Base URL: `SERVER_URL` (default `http://localhost:4000`). All responses are JSON unless noted.

| Method & path | Auth | Description |
|---|---|---|
| `GET /health` | – | `{"status":"ok"}` after a `SELECT 1` |
| `GET /auth/providers` | – | `{"providers":[{"name":"google","authUrl":…},{"name":"github",…}]}` |
| `GET /auth/:provider` | – | 302 to Google/GitHub. Sets the state and verifier cookies. Unknown provider → 404. |
| `GET /auth/:provider/callback` | – | Provider redirect target. On success it sets the session cookies and sends a 302 to `CLIENT_URL/auth/callback?success=1`; on failure, a 302 to `…?error=<invalid_state\|email_not_verified\|access_denied\|oauth_failed>`. |
| `GET /auth/csrf` | – | `{"csrfToken": "…"}` and sets the `csrf_token` cookie |
| `POST /auth/refresh` | refresh cookie + CSRF | Rotates the tokens and sets new cookies. `401 refresh_unknown\|refresh_expired\|refresh_reused`. |
| `POST /auth/logout` | CSRF | Revokes the refresh family and clears the cookies. Returns `204`. |
| `GET /auth/me` | access token | `{"user":{"id","email","name","avatar_url","created_at"}}` |
| `GET /user/profile` | access token | `{"user":…, "connectedProviders":[{"provider","email","connectedAt"}]}` |

Errors: `401 unauthenticated`, `401 invalid_or_expired_token`, `403 csrf_token_invalid`,
`403 origin_not_allowed`, `429 rate_limited`, `404 not_found`, `500 internal_error`.

## Roadmap (not yet built)

- More providers (Apple, Microsoft, …). Each would need a provider module, a schema `CHECK` update and tests.
- Revoking access tokens before they expire (token version or deny-list)
- Load testing: no throughput or latency numbers have been measured
- Scheduled cleanup of expired refresh tokens
- Frontend tests (e.g. Playwright)
