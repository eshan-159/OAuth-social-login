# OAuth Social Login Aggregator — API Documentation

Base URL: `http://localhost:4000`

---

## Authentication Flow

All OAuth flows use the Authorization Code grant type with PKCE-style state parameter for CSRF protection.

### Flow Summary
1. Client redirects user to `GET /auth/{provider}`
2. Server generates a CSRF `state` token, stores it, and redirects to the OAuth provider
3. Provider authenticates the user and redirects to `GET /auth/{provider}/callback`
4. Server validates `state`, exchanges the authorization `code` for tokens, creates/finds the user
5. Server sets secure HTTP-only cookies (`access_token`, `refresh_token`) and redirects to the client

---

## Endpoints

### `GET /health`
Health check endpoint.

**Response** `200 OK`
```json
{
  "status": "ok",
  "timestamp": "2026-03-10T00:00:00.000Z"
}
```

---

### `GET /auth/providers`
List all supported OAuth providers.

**Response** `200 OK`
```json
{
  "providers": [
    { "name": "google", "authUrl": "http://localhost:4000/auth/google" },
    { "name": "github", "authUrl": "http://localhost:4000/auth/github" },
    { "name": "facebook", "authUrl": "http://localhost:4000/auth/facebook" },
    { "name": "apple", "authUrl": "http://localhost:4000/auth/apple" },
    { "name": "microsoft", "authUrl": "http://localhost:4000/auth/microsoft" }
  ]
}
```

---

### `GET /auth/:provider`
Initiate OAuth flow. Redirects the user to the provider's authorization page.

**Supported providers:** `google`, `github`, `facebook`, `apple`, `microsoft`

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `redirect` | string (optional) | URL to redirect after auth callback |

**Response:** `302 Redirect` to provider's OAuth consent screen

---

### `GET /auth/:provider/callback`
OAuth callback endpoint. Handles the authorization code exchange.

> Apple uses `POST /auth/apple/callback` due to `response_mode=form_post`.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `code` | string | Authorization code from provider |
| `state` | string | CSRF state token |

**Response:** `302 Redirect` to `{CLIENT_URL}/auth/callback?success=true`

**On Error:** `302 Redirect` to `{CLIENT_URL}/auth/callback?error=authentication_failed`

**Cookies Set:**
| Cookie | Path | HttpOnly | Secure | SameSite | Max Age |
|--------|------|----------|--------|----------|---------|
| `access_token` | `/` | Yes | Yes (prod) | Lax | 15 min |
| `refresh_token` | `/auth/refresh-token` | Yes | Yes (prod) | Lax | 7 days |

---

### `GET /auth/me`
Get the currently authenticated user.

**Authentication:** Required (Bearer token or `access_token` cookie)

**Response** `200 OK`
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "name": "John Doe",
    "avatar": "https://...",
    "created_at": "2026-03-10T00:00:00.000Z"
  }
}
```

**Error** `401 Unauthorized`
```json
{ "error": "Authentication required" }
```

---

### `POST /auth/logout`
Log out the current user. Revokes all refresh tokens and clears cookies.

**Authentication:** Required

**Response** `200 OK`
```json
{ "message": "Logged out successfully" }
```

---

### `POST /auth/refresh-token`
Refresh an expired access token using a refresh token. Implements token rotation.

**Authentication:** Refresh token via cookie or request body

**Request Body (optional):**
```json
{ "refreshToken": "raw-refresh-token-string" }
```

**Response** `200 OK`
```json
{
  "accessToken": "new.jwt.token",
  "message": "Token refreshed successfully"
}
```

Also sets new `access_token` and `refresh_token` cookies.

**Error** `401 Unauthorized`
```json
{ "error": "Invalid or revoked refresh token" }
```

> **Note:** If a revoked refresh token is reused (potential token theft), the entire token family is invalidated for security.

---

### `GET /user/profile`
Get detailed user profile including connected OAuth providers.

**Authentication:** Required

**Response** `200 OK`
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "name": "John Doe",
    "avatar": "https://...",
    "created_at": "2026-03-10T00:00:00.000Z"
  },
  "connectedProviders": [
    { "provider": "google", "connectedAt": "2026-03-10T00:00:00.000Z" },
    { "provider": "github", "connectedAt": "2026-03-10T00:00:00.000Z" }
  ]
}
```

---

## Error Responses

All errors follow a consistent format:

```json
{ "error": "Human-readable error message" }
```

| Status Code | Description |
|-------------|-------------|
| 400 | Bad request / Invalid parameters |
| 401 | Authentication required or invalid |
| 404 | Route not found |
| 429 | Rate limit exceeded |
| 500 | Internal server error |

---

## Rate Limits

| Scope | Window | Max Requests |
|-------|--------|-------------|
| Global | 15 min | 100 |
| Auth endpoints | 15 min | 30 |

---

## Security Features

- **CSRF Protection:** Random `state` parameter validated on callback
- **Token Rotation:** Refresh tokens are single-use; reuse invalidates the family
- **Secure Cookies:** HttpOnly, Secure (production), SameSite=Lax
- **Helmet:** Security headers (CSP, HSTS, X-Frame-Options, etc.)
- **Rate Limiting:** Per-IP request throttling
- **Redirect Validation:** Only allowed origins accepted
- **Short Token Expiry:** Access tokens expire in 15 minutes
