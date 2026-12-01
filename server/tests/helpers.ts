import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { Pool } from 'pg';
import request from 'supertest';
import { createApp } from '../src/app';
import { type Env, loadEnv } from '../src/config';
import { migrate } from '../src/db/migrate';
import { createPool } from '../src/db/pool';
import { createLogger } from '../src/logger';
import { GITHUB_EMAILS_URL, GITHUB_TOKEN_URL, GITHUB_USER_URL } from '../src/services/providers/github';
import { GOOGLE_TOKEN_URL, GOOGLE_USERINFO_URL } from '../src/services/providers/google';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:54329/oauth_test';

export const baseEnv = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  SERVER_URL: 'http://api.test',
  CLIENT_URL: 'http://app.test',
  DATABASE_URL: TEST_DB,
  JWT_ACCESS_SECRET: 'test-secret-test-secret-test-secret-123',
  GOOGLE_CLIENT_ID: 'gid',
  GOOGLE_CLIENT_SECRET: 'gsecret',
  GITHUB_CLIENT_ID: 'hid',
  GITHUB_CLIENT_SECRET: 'hsecret',
  COOKIE_SECURE: 'false',
};

export function makeEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({ ...baseEnv, ...overrides });
}

let pool: Pool | undefined;
export async function getPool(): Promise<Pool> {
  if (!pool) {
    pool = createPool(TEST_DB);
    await migrate(pool);
  }
  return pool;
}

export async function resetDb() {
  const p = await getPool();
  await p.query('TRUNCATE refresh_tokens, oauth_accounts, users RESTART IDENTITY CASCADE');
}

export async function closePool() {
  await pool?.end();
  pool = undefined;
}

export async function makeApp(overrides: Record<string, string> = {}) {
  const env = makeEnv(overrides);
  const app = createApp({ env, pool: await getPool(), logger: createLogger('silent') });
  return { env, app };
}

/** Recorded bodies sent to provider token endpoints. */
export const seen: { googleToken?: URLSearchParams; githubToken?: URLSearchParams } = {};

export const googleUser = { sub: 'g-123', email: 'Alice@Example.com', email_verified: true, name: 'Alice', picture: 'https://img/a.png' };
export const githubUser = { id: 42, login: 'alice', name: 'Alice GH', avatar_url: 'https://img/gh.png' };
export const githubEmails = [
  { email: 'old@example.com', primary: false, verified: true },
  { email: 'alice@example.com', primary: true, verified: true },
];

export const providerMocks = setupServer(
  http.post(GOOGLE_TOKEN_URL, async ({ request }) => {
    seen.googleToken = new URLSearchParams(await request.text());
    if (seen.googleToken.get('code') === 'bad') return HttpResponse.json({ error: 'invalid_grant' }, { status: 400 });
    return HttpResponse.json({ access_token: 'google-at', token_type: 'Bearer', expires_in: 3600 });
  }),
  http.get(GOOGLE_USERINFO_URL, () => HttpResponse.json(state.google)),
  http.post(GITHUB_TOKEN_URL, async ({ request }) => {
    seen.githubToken = new URLSearchParams(await request.text());
    return HttpResponse.json({ access_token: 'github-at', token_type: 'bearer' });
  }),
  http.get(GITHUB_USER_URL, () => HttpResponse.json(githubUser)),
  http.get(GITHUB_EMAILS_URL, () => HttpResponse.json(state.githubEmails)),
);

/** Mutable provider responses, reset per test. */
export const state = { google: { ...googleUser } as Record<string, unknown>, githubEmails: [...githubEmails] };
export function resetProviderState() {
  state.google = { ...googleUser };
  state.githubEmails = [...githubEmails];
  seen.googleToken = undefined;
  seen.githubToken = undefined;
}

export function cookieMap(res: request.Response): Record<string, string> {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const out: Record<string, string> = {};
  for (const c of raw ?? []) {
    const [pair] = c.split(';');
    const i = pair.indexOf('=');
    out[pair.slice(0, i)] = decodeURIComponent(pair.slice(i + 1));
  }
  return out;
}

export function rawSetCookie(res: request.Response, name: string): string | undefined {
  return (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) => c.startsWith(`${name}=`));
}

/** Run start + callback for a provider and return the agent holding the session cookies. */
export async function login(app: Parameters<typeof request.agent>[0], provider: 'google' | 'github', code = 'good') {
  const agent = request.agent(app);
  const start = await agent.get(`/auth/${provider}`);
  const stateParam = new URL(start.headers.location).searchParams.get('state')!;
  const cb = await agent.get(`/auth/${provider}/callback?code=${code}&state=${encodeURIComponent(stateParam)}`);
  return { agent, start, cb };
}

export async function csrf(agent: ReturnType<typeof request.agent>): Promise<string> {
  const r = await agent.get('/auth/csrf');
  return r.body.csrfToken as string;
}
