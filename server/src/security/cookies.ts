import type { CookieOptions } from 'express';
import type { Env } from '../config';

function isSecure(env: Env): boolean {
  return env.NODE_ENV === 'production' ? true : env.COOKIE_SECURE;
}

export function sessionCookieOptions(env: Env): CookieOptions {
  return {
    httpOnly: true,
    secure: isSecure(env),
    sameSite: 'strict',
    path: '/',
    maxAge: env.SESSION_TTL_SECONDS * 1000
  };
}

export function oauthTempCookieOptions(env: Env): CookieOptions {
  // Must survive provider -> callback cross-site top-level navigation.
  return {
    httpOnly: true,
    secure: isSecure(env),
    sameSite: 'lax',
    path: '/auth',
    maxAge: 10 * 60 * 1000
  };
}

export function clearCookieOptions(env: Env): CookieOptions {
  return {
    httpOnly: true,
    secure: isSecure(env),
    sameSite: 'strict',
    path: '/'
  };
}
