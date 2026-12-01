import type { CookieOptions, Response } from 'express';
import type { Env } from '../config';

export const COOKIES = {
  access: 'access_token',
  refresh: 'refresh_token',
  csrf: 'csrf_token',
  state: (p: string) => `oauth_state_${p}`,
  verifier: (p: string) => `oauth_verifier_${p}`,
};

export const REFRESH_PATH = '/auth';

export function cookieBase(env: Env): CookieOptions {
  return { httpOnly: true, secure: env.COOKIE_SECURE, path: '/' };
}

/** Short-lived state/verifier cookies. Lax so they survive the provider -> callback top-level redirect. */
export function oauthTempCookie(env: Env): CookieOptions {
  return { ...cookieBase(env), sameSite: 'lax', path: '/auth', maxAge: 10 * 60 * 1000 };
}

export function setSessionCookies(res: Response, env: Env, accessToken: string, refreshToken: string): void {
  res.cookie(COOKIES.access, accessToken, { ...cookieBase(env), sameSite: 'lax', maxAge: env.ACCESS_TOKEN_TTL_SECONDS * 1000 });
  res.cookie(COOKIES.refresh, refreshToken, {
    ...cookieBase(env),
    sameSite: 'strict',
    path: REFRESH_PATH,
    maxAge: env.REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function clearSessionCookies(res: Response, env: Env): void {
  res.clearCookie(COOKIES.access, { ...cookieBase(env), sameSite: 'lax' });
  res.clearCookie(COOKIES.refresh, { ...cookieBase(env), sameSite: 'strict', path: REFRESH_PATH });
}
