<<<<<<< HEAD
# Auth2 (Google + GitHub OAuth)

Minimal, production-grade OAuth login system:
- **Client**: Next.js (`/client`)
- **Server**: Node.js + Express (`/server`)
- **DB**: PostgreSQL (`/db`)

## Folder structure

- `/client` Next.js app
- `/server` Express API + OAuth
- `/db` SQL schema + migrations

## Prereqs

- Node.js 18+
- PostgreSQL 13+

## 1) Create OAuth apps

### Google

- Create OAuth Client in Google Cloud Console.
- Authorized redirect URI:
  - `http://localhost:4000/auth/google/callback`

### GitHub

- Create OAuth App in GitHub settings.
- Authorization callback URL:
  - `http://localhost:4000/auth/github/callback`

## 2) Database setup

Create DB (example):

```bash
createdb auth2
```

Run migration:

```bash
psql "$DATABASE_URL" -f db/migrations/001_init.sql
```

## 3) Environment variables

Copy env examples and fill secrets:

```bash
cp .env.example .env
cp server/.env.example server/.env
cp client/.env.example client/.env.local
```

Edit:
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
- `DATABASE_URL`
- `JWT_SECRET` (32+ chars)

Local HTTP note:
- `COOKIE_SECURE=true` requires HTTPS to set cookies. For local HTTP only, set `COOKIE_SECURE=false` (dev-only).

## 4) Install dependencies

From repo root:

```bash
npm install
```

This installs workspace deps for both `/server` and `/client`.

## 5) Run locally

In one terminal:

```bash
npm run dev
```

- Client: `http://localhost:3000/login`
- Server: `http://localhost:4000`

## 6) Test the login flow

1. Open `http://localhost:3000/login`
2. Click **Continue with Google**
3. Complete OAuth consent
4. You should land on `/dashboard`
5. Refresh `/dashboard` (should remain signed in)
6. Click **Logout**
7. Confirm you are redirected to `/login`

Repeat with GitHub.

## Notes (security)

- Session is a JWT stored in an **HttpOnly** cookie with `SameSite=Strict`.
- OAuth uses **state** (CSRF) + **PKCE**.
- GitHub email is resolved via `/user/emails` and must be **primary + verified**.
- Rate limiting + Helmet + strict CORS are enabled.

## Screenshots

*(Add your frontend screenshots here by replacing the placeholder links)*
- **Login Page**:
  ![Login Page](https://via.placeholder.com/800x400?text=Login+Page)
- **Dashboard**:
  ![Dashboard](https://via.placeholder.com/800x400?text=Dashboard+View)

## System Performance & Benchmarks

The custom Node.js/PostgreSQL architecture yields the following estimated performance bounds for authentication workflows:

- **JWT Validation (Stateless):** ~3,000 - 5,000 Req/sec. Latency < 5ms.
- **Database Read (User Fetch via UUID):** ~1,000 - 2,500 Req/sec. Latency ~10-15ms.
- **Database Write (New User Creation):** ~300 - 800 Req/sec. Latency ~25-40ms.
- **OAuth Callback Flow:** Dictated by GitHub/Google network latency, usually ~150-300ms total.

=======
# OAuth Social Login Aggregator

A production-ready platform that provides unified OAuth social login across multiple providers through a single API — similar to Auth0 or Clerk.

> **Cross-platform:** Works on macOS, Linux, and Windows. All code uses platform-agnostic Node.js APIs.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENT (Next.js)                         │
│  ┌──────────┐  ┌────────────┐  ┌───────────┐                   │
│  │  /login   │  │ /dashboard │  │  /profile  │                  │
│  └─────┬─────┘  └─────┬──────┘  └─────┬─────┘                  │
│        └───────────────┼───────────────┘                        │
│                        │ HTTP (cookies)                         │
└────────────────────────┼────────────────────────────────────────┘
                         │
┌────────────────────────┼────────────────────────────────────────┐
│                   SERVER (Express + TS)                          │
│                        │                                        │
│  ┌─────────────────────▼──────────────────────┐                 │
│  │              API Routes                     │                │
│  │  /auth/:provider  /auth/me  /auth/logout    │                │
│  │  /auth/:provider/callback  /refresh-token   │                │
│  └─────────────────────┬──────────────────────┘                 │
│                        │                                        │
│  ┌─────────────────────▼──────────────────────┐                 │
│  │           OAuth Provider Services           │                │
│  │  Google │ GitHub │ Facebook │ Apple │ MSFT  │                │
│  └─────────────────────┬──────────────────────┘                 │
│                        │                                        │
│  ┌─────────────────────▼──────────────────────┐                 │
│  │    JWT Service  │  User Model  │  Tokens   │                 │
│  └─────────────────────┬──────────────────────┘                 │
│                        │                                        │
└────────────────────────┼────────────────────────────────────────┘
                         │
               ┌─────────▼─────────┐
               │    PostgreSQL      │
               │  users             │
               │  oauth_accounts    │
               │  refresh_tokens    │
               │  oauth_states      │
               └───────────────────┘
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js, Express, TypeScript |
| Frontend | Next.js 14, React 18, Tailwind CSS |
| Database | PostgreSQL 16 |
| Auth | JWT (access + refresh), OAuth 2.0 |
| Security | Helmet, CORS, rate limiting, CSRF state, secure cookies |
| DevOps | Docker, Docker Compose |

## Supported OAuth Providers

- **Google** — OpenID Connect
- **GitHub** — OAuth 2.0
- **Facebook** — OAuth 2.0
- **Apple** — Sign in with Apple (form_post)
- **Microsoft** — Microsoft Identity Platform v2.0

## Project Structure

```
auth/
├── server/                    # Backend
│   ├── src/
│   │   ├── app.ts             # Express app entry
│   │   ├── config/            # Environment config
│   │   ├── auth/              # OAuth provider implementations
│   │   │   ├── google.ts
│   │   │   ├── github.ts
│   │   │   ├── facebook.ts
│   │   │   ├── apple.ts
│   │   │   └── microsoft.ts
│   │   ├── controllers/       # Request handlers
│   │   ├── routes/            # Route definitions
│   │   ├── services/          # JWT service
│   │   ├── models/            # DB models & types
│   │   ├── middleware/        # Auth, error handling
│   │   ├── db/                # Database pool & migrations
│   │   └── utils/             # Helpers
│   ├── Dockerfile
│   └── package.json
├── client/                    # Frontend
│   ├── src/
│   │   ├── app/               # Next.js App Router pages
│   │   │   ├── login/
│   │   │   ├── dashboard/
│   │   │   ├── profile/
│   │   │   └── auth/callback/
│   │   ├── components/        # React components
│   │   ├── hooks/             # Auth context
│   │   └── lib/               # API client
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml         # Production deploy
├── docker-compose.dev.yml     # Dev (DB only)
├── API.md                     # API documentation
└── README.md
```

## Database Schema

```
┌──────────────┐     ┌──────────────────┐     ┌──────────────────┐
│    users     │     │  oauth_accounts  │     │ refresh_tokens   │
├──────────────┤     ├──────────────────┤     ├──────────────────┤
│ id (PK)      │◄────│ user_id (FK)     │     │ id (PK)          │
│ email        │     │ id (PK)          │     │ user_id (FK)     │
│ name         │     │ provider         │     │ token_hash       │
│ avatar       │     │ provider_user_id │     │ family_id        │
│ created_at   │     │ access_token     │     │ expires_at       │
│ updated_at   │     │ refresh_token    │     │ revoked          │
└──────────────┘     │ token_expires_at │     │ replaced_by (FK) │
                     │ profile_data     │     │ created_at       │
                     │ created_at       │     └──────────────────┘
                     │ updated_at       │
                     └──────────────────┘

┌──────────────────┐
│  oauth_states    │
├──────────────────┤
│ id (PK)          │
│ state (UNIQUE)   │
│ provider         │
│ redirect_url     │
│ expires_at       │
│ created_at       │
└──────────────────┘
```

## Quick Start

### Beginner Run Guide (Windows First)

If you are new, follow this exact order.

1. Open a terminal in the project root (`auth/`).
2. Create env files.
3. Start PostgreSQL with Docker.
4. Run DB migrations.
5. Start backend and frontend in two terminals.

**Windows (PowerShell) - Recommended**
```powershell
Copy-Item .env.example .env
Copy-Item server/.env.example server/.env
Copy-Item client/.env.local.example client/.env.local

docker compose -f docker-compose.dev.yml up -d

cd server
npm install
npm run migrate
npm run dev
```

Open a second PowerShell window:
```powershell
cd client
npm install
npm run dev
```

If port `3000` is already in use:
```powershell
cd client
npm run dev -- -p 3001
```

Then open `http://localhost:3001`.

**Windows (Command Prompt)**
```cmd
copy .env.example .env
copy server\.env.example server\.env
copy client\.env.local.example client\.env.local

docker compose -f docker-compose.dev.yml up -d

cd server
npm install
npm run migrate
npm run dev
```

Open a second Command Prompt window:
```cmd
cd client
npm install
npm run dev
```

**macOS / Linux**
```bash
cp .env.example .env
cp server/.env.example server/.env
cp client/.env.local.example client/.env.local

docker compose -f docker-compose.dev.yml up -d

cd server
npm install
npm run migrate
npm run dev
```

Open a second terminal:
```bash
cd client
npm install
npm run dev
```

App URLs:
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`

If port `3000` is already in use:
```bash
cd client
npm run dev -- -p 3001
```

Then open `http://localhost:3001`.

Common fixes:
- `Cannot connect to the Docker daemon`: Start Docker Desktop first, then rerun compose.
- OAuth buttons redirect but login fails: fill valid provider credentials in `server/.env`.
- DB migration fails: confirm Postgres is running with `docker compose -f docker-compose.dev.yml ps`.
- Want to stop everything: close dev servers with `Ctrl+C`, then run `docker compose -f docker-compose.dev.yml down`.

### Prerequisites
- Node.js 20+
- PostgreSQL 16+ (or Docker)
- OAuth credentials for at least one provider
- **Windows**: [Docker Desktop for Windows](https://docs.docker.com/desktop/install/windows-install/) (uses WSL2 backend)

### 1. Clone & Install

```bash
# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

### 2. Start Database

```bash
# Using Docker (works on macOS, Linux, and Windows with Docker Desktop)
docker compose -f docker-compose.dev.yml up -d

# Or use your existing PostgreSQL instance
```

### 3. Configure Environment

**macOS / Linux:**
```bash
cp server/.env.example server/.env
cp client/.env.local.example client/.env.local
```

**Windows (Command Prompt):**
```cmd
copy server\.env.example server\.env
copy client\.env.local.example client\.env.local
```

**Windows (PowerShell):**
```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.local.example client/.env.local
```

Then edit `server/.env` with your database URL and OAuth credentials.

### 4. Run Migrations

```bash
cd server
npm run migrate
```

### 5. Start Development Servers

```bash
# Terminal 1 - Backend
cd server
npm run dev

# Terminal 2 - Frontend
cd client
npm run dev
```

Open http://localhost:3000

## OAuth Provider Setup

### Google
1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Create OAuth 2.0 Client ID (Web application)
3. Add `http://localhost:4000/auth/google/callback` as authorized redirect URI
4. Copy Client ID and Client Secret to `.env`

### GitHub
1. Go to [GitHub Developer Settings](https://github.com/settings/developers)
2. Create new OAuth App
3. Set callback URL: `http://localhost:4000/auth/github/callback`
4. Copy Client ID and Client Secret to `.env`

### Facebook
1. Go to [Facebook Developers](https://developers.facebook.com/apps)
2. Create new app → Consumer type
3. Set up Facebook Login, add redirect URI: `http://localhost:4000/auth/facebook/callback`
4. Copy App ID and App Secret to `.env`

### Apple
1. Go to [Apple Developer Portal](https://developer.apple.com/account)
2. Create Service ID and configure Sign in with Apple
3. Add return URL: `http://localhost:4000/auth/apple/callback`
4. Generate a private key and copy credentials to `.env`

### Microsoft
1. Go to [Azure Portal](https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps)
2. Register new application
3. Add redirect URI: `http://localhost:4000/auth/microsoft/callback`
4. Create client secret and copy credentials to `.env`

## Docker Production Deployment

**macOS / Linux:**
```bash
cp .env.example .env
```

**Windows (Command Prompt):**
```cmd
copy .env.example .env
```

Edit `.env` with production secrets and OAuth credentials, then:

```bash
# Build and start all services (works on all OSes with Docker Desktop)
docker compose up -d --build

# Run migrations
docker compose exec server node dist/db/migrate.js
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:4000

## Security Features

| Feature | Implementation |
|---------|---------------|
| CSRF Protection | Random `state` param stored in DB, validated on callback |
| Token Rotation | Single-use refresh tokens; reuse revokes entire family |
| Secure Cookies | HttpOnly, Secure, SameSite=Lax, path-restricted |
| Rate Limiting | 100 req/15min global, 30 req/15min for auth |
| Security Headers | Helmet (CSP, HSTS, X-Frame-Options, etc.) |
| Short Expiry | Access tokens: 15 minutes, Refresh tokens: 7 days |
| Redirect Validation | Only allowed origins accepted for redirects |
| Account Linking | Same-email accounts are linked across providers |

## API Reference

See [API.md](API.md) for complete API documentation.

### Key Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/auth/:provider` | Initiate OAuth flow |
| GET | `/auth/:provider/callback` | OAuth callback |
| GET | `/auth/me` | Get current user |
| POST | `/auth/logout` | Log out |
| POST | `/auth/refresh-token` | Refresh access token |
| GET | `/auth/providers` | List providers |
| GET | `/user/profile` | User profile + providers |
| GET | `/health` | Health check |

## License

MIT
>>>>>>> 6c3e1ec99cbab49f10d6c43302f53a9827c48357
