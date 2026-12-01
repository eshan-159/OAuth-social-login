import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closePool, cookieMap, csrf, getPool, login, makeApp, providerMocks, rawSetCookie, resetDb, resetProviderState, seen, state,
} from './helpers';
import { codeChallengeS256 } from '../src/services/pkce';
import { hashToken } from '../src/services/tokens.service';

beforeAll(() => providerMocks.listen({ onUnhandledRequest: 'bypass' }));
afterAll(async () => {
  providerMocks.close();
  await closePool();
});
beforeEach(async () => {
  await resetDb();
  resetProviderState();
});

describe('OAuth start', () => {
  it('redirects to Google with S256 PKCE and sets httpOnly state/verifier cookies', async () => {
    const { app } = await makeApp();
    const res = await request(app).get('/auth/google');
    expect(res.status).toBe(302);
    const url = new URL(res.headers.location);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('redirect_uri')).toBe('http://api.test/auth/google/callback');

    const cookies = cookieMap(res);
    expect(url.searchParams.get('state')).toBe(cookies.oauth_state_google);
    expect(url.searchParams.get('code_challenge')).toBe(codeChallengeS256(cookies.oauth_verifier_google));
    const raw = rawSetCookie(res, 'oauth_verifier_google')!;
    expect(raw).toMatch(/HttpOnly/);
    expect(raw).toMatch(/SameSite=Lax/);
    expect(raw).toMatch(/Path=\/auth/);
  });

  it('404s for unsupported providers', async () => {
    const { app } = await makeApp();
    expect((await request(app).get('/auth/facebook')).status).toBe(404);
  });
});

describe('OAuth callback', () => {
  it('rejects a state mismatch and sets no session', async () => {
    const { app } = await makeApp();
    const agent = request.agent(app);
    await agent.get('/auth/google');
    const res = await agent.get('/auth/google/callback?code=good&state=forged');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://app.test/auth/callback?error=invalid_state');
    expect(cookieMap(res).access_token ?? '').toBe('');
    expect(seen.googleToken).toBeUndefined(); // no token exchange attempted
  });

  it('rejects a callback without the state cookie', async () => {
    const { app } = await makeApp();
    const res = await request(app).get('/auth/google/callback?code=good&state=abc');
    expect(res.headers.location).toContain('error=invalid_state');
  });

  it('Google success: exchanges code with the PKCE verifier, creates the user and sets cookies', async () => {
    const { app } = await makeApp();
    const { start, cb } = await login(app, 'google');
    expect(cb.status).toBe(302);
    expect(cb.headers.location).toBe('http://app.test/auth/callback?success=1');

    expect(seen.googleToken!.get('code')).toBe('good');
    expect(seen.googleToken!.get('code_verifier')).toBe(cookieMap(start).oauth_verifier_google);
    expect(seen.googleToken!.get('grant_type')).toBe('authorization_code');

    expect(rawSetCookie(cb, 'access_token')).toMatch(/HttpOnly/);
    const refresh = rawSetCookie(cb, 'refresh_token')!;
    expect(refresh).toMatch(/HttpOnly/);
    expect(refresh).toMatch(/SameSite=Strict/);
    expect(refresh).toMatch(/Path=\/auth/);

    const pool = await getPool();
    const users = await pool.query('SELECT email FROM users');
    expect(users.rows).toEqual([{ email: 'alice@example.com' }]);
    const tokens = await pool.query('SELECT token_hash FROM refresh_tokens');
    expect(tokens.rows[0].token_hash).toBe(hashToken(cookieMap(cb).refresh_token)); // stored hashed
    expect(tokens.rows[0].token_hash).not.toBe(cookieMap(cb).refresh_token);
  });

  it('rejects a Google account with an unverified email', async () => {
    state.google = { ...state.google, email_verified: false };
    const { app } = await makeApp();
    const { cb } = await login(app, 'google');
    expect(cb.headers.location).toContain('error=email_not_verified');
    expect((await (await getPool()).query('SELECT count(*)::int AS n FROM users')).rows[0].n).toBe(0);
  });

  it('redirects with a generic error when the provider token exchange fails', async () => {
    const { app } = await makeApp();
    const { cb } = await login(app, 'google', 'bad');
    expect(cb.headers.location).toContain('error=oauth_failed');
  });

  it('GitHub success uses only the primary verified email', async () => {
    const { app } = await makeApp();
    const { cb, agent } = await login(app, 'github');
    expect(cb.headers.location).toContain('success=1');
    expect(seen.githubToken!.get('code_verifier')).toBeTruthy();
    const me = await agent.get('/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('alice@example.com');
  });

  it('GitHub without a primary verified email is rejected', async () => {
    state.githubEmails = [{ email: 'alice@example.com', primary: true, verified: false }];
    const { app } = await makeApp();
    const { cb } = await login(app, 'github');
    expect(cb.headers.location).toContain('error=email_not_verified');
  });

  it('links a second provider to the same user by verified email', async () => {
    const { app } = await makeApp();
    await login(app, 'google');
    const { agent } = await login(app, 'github');
    const profile = await agent.get('/user/profile');
    expect(profile.status).toBe(200);
    expect(profile.body.connectedProviders.map((p: { provider: string }) => p.provider).sort()).toEqual(['github', 'google']);
    expect((await (await getPool()).query('SELECT count(*)::int AS n FROM users')).rows[0].n).toBe(1);
  });
});

describe('refresh tokens', () => {
  it('rotates: new refresh token, old one revoked and linked via replaced_by', async () => {
    const { app } = await makeApp();
    const { agent, cb } = await login(app, 'google');
    const first = cookieMap(cb).refresh_token;
    const token = await csrf(agent);

    const r = await agent.post('/auth/refresh').set('x-csrf-token', token).set('origin', 'http://app.test');
    expect(r.status).toBe(200);
    const second = cookieMap(r).refresh_token;
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);

    const pool = await getPool();
    const old = await pool.query('SELECT revoked, replaced_by, family_id FROM refresh_tokens WHERE token_hash = $1', [hashToken(first)]);
    const neu = await pool.query('SELECT id, revoked, family_id FROM refresh_tokens WHERE token_hash = $1', [hashToken(second)]);
    expect(old.rows[0].revoked).toBe(true);
    expect(old.rows[0].replaced_by).toBe(neu.rows[0].id);
    expect(neu.rows[0].revoked).toBe(false);
    expect(neu.rows[0].family_id).toBe(old.rows[0].family_id);
  });

  it('reusing an old refresh token revokes the whole family', async () => {
    const { app } = await makeApp();
    const { agent, cb } = await login(app, 'google');
    const first = cookieMap(cb).refresh_token;
    const token = await csrf(agent);
    const rotated = await agent.post('/auth/refresh').set('x-csrf-token', token);
    const second = cookieMap(rotated).refresh_token;

    // Attacker replays the first (already rotated) token.
    const replay = await request(app).post('/auth/refresh').set('x-csrf-token', 't').set('Cookie', `refresh_token=${first}; csrf_token=t`);
    expect(replay.status).toBe(401);
    expect(replay.body.error).toBe('refresh_reused');

    const pool = await getPool();
    const live = await pool.query('SELECT count(*)::int AS n FROM refresh_tokens WHERE revoked = false');
    expect(live.rows[0].n).toBe(0);

    // The legitimate user's current token no longer works either.
    const victim = await request(app).post('/auth/refresh').set('x-csrf-token', 't').set('Cookie', `refresh_token=${second}; csrf_token=t`);
    expect(victim.status).toBe(401);
  });

  it('logout revokes the refresh family and clears cookies', async () => {
    const { app } = await makeApp();
    const { agent, cb } = await login(app, 'google');
    const refresh = cookieMap(cb).refresh_token;
    const token = await csrf(agent);
    const out = await agent.post('/auth/logout').set('x-csrf-token', token);
    expect(out.status).toBe(204);
    expect(rawSetCookie(out, 'access_token')).toMatch(/Expires=Thu, 01 Jan 1970/);
    const r = await (await getPool()).query('SELECT revoked FROM refresh_tokens WHERE token_hash = $1', [hashToken(refresh)]);
    expect(r.rows[0].revoked).toBe(true);
  });
});

describe('CSRF', () => {
  it('rejects state-changing requests without a matching token', async () => {
    const { app } = await makeApp();
    const { agent } = await login(app, 'google');
    expect((await agent.post('/auth/refresh')).status).toBe(403);
    await csrf(agent);
    expect((await agent.post('/auth/refresh').set('x-csrf-token', 'wrong')).status).toBe(403);
  });

  it('rejects a disallowed Origin even with a valid token', async () => {
    const { app } = await makeApp();
    const { agent } = await login(app, 'google');
    const token = await csrf(agent);
    const r = await agent.post('/auth/logout').set('x-csrf-token', token).set('origin', 'http://evil.test');
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('origin_not_allowed');
  });
});

describe('protected routes', () => {
  it('reject a missing token', async () => {
    const { app } = await makeApp();
    expect((await request(app).get('/auth/me')).status).toBe(401);
    expect((await request(app).get('/user/profile')).status).toBe(401);
  });

  it('reject an expired token', async () => {
    const { app, env } = await makeApp();
    const expired = jwt.sign({ sub: '00000000-0000-0000-0000-000000000000', email: 'x@y.z' }, env.JWT_ACCESS_SECRET, {
      expiresIn: -10, issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE,
    });
    const r = await request(app).get('/user/profile').set('Authorization', `Bearer ${expired}`);
    expect(r.status).toBe(401);
    expect(r.body.error).toBe('invalid_or_expired_token');
  });

  it('reject a token signed with another secret', async () => {
    const { app, env } = await makeApp();
    const forged = jwt.sign({ sub: 'x', email: 'x@y.z' }, 'another-secret-another-secret-12345', { issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE });
    expect((await request(app).get('/auth/me').set('Authorization', `Bearer ${forged}`)).status).toBe(401);
  });

  it('accept a valid session cookie', async () => {
    const { app } = await makeApp();
    const { agent } = await login(app, 'google');
    const r = await agent.get('/user/profile');
    expect(r.status).toBe(200);
    expect(r.body.user.email).toBe('alice@example.com');
    expect(r.body.connectedProviders).toHaveLength(1);
  });
});

describe('rate limiting and health', () => {
  it('returns 429 once the /auth limit is exceeded', async () => {
    const { app } = await makeApp({ RATE_LIMIT_AUTH_MAX: '3' });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await request(app).get('/auth/providers')).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
  });

  it('health checks the database', async () => {
    const { app } = await makeApp();
    const r = await request(app).get('/health');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ status: 'ok' });
  });

  it('sets helmet security headers and strict CORS', async () => {
    const { app } = await makeApp();
    const ok = await request(app).get('/health').set('origin', 'http://app.test');
    expect(ok.headers['access-control-allow-origin']).toBe('http://app.test');
    expect(ok.headers['x-content-type-options']).toBe('nosniff');
    const bad = await request(app).get('/health').set('origin', 'http://evil.test');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});
