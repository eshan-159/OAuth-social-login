import type { NextFunction, Request, Response } from 'express';
import type { Env } from '../config';
import { COOKIES, cookieBase } from '../services/cookies';
import { randomToken, timingSafeEqual } from '../services/pkce';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER = 'x-csrf-token';

/** GET /auth/csrf: issue a token as a cookie and in the body (double-submit pattern). */
export function issueCsrf(env: Env) {
  return (_req: Request, res: Response) => {
    const token = randomToken(24);
    res.cookie(COOKIES.csrf, token, { ...cookieBase(env), sameSite: 'strict', maxAge: 2 * 60 * 60 * 1000 });
    res.json({ csrfToken: token });
  };
}

/**
 * For state-changing requests: the Origin (if sent) must be an allowed origin and the
 * X-CSRF-Token header must match the csrf_token cookie.
 */
export function csrfProtection(env: Env) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (SAFE.has(req.method)) return next();
    const origin = req.headers.origin;
    if (origin && !env.corsOrigins.includes(origin)) {
      return res.status(403).json({ error: 'origin_not_allowed' });
    }
    const header = req.headers[CSRF_HEADER];
    const cookie = req.cookies?.[COOKIES.csrf] as string | undefined;
    if (typeof header !== 'string' || !cookie || !timingSafeEqual(header, cookie)) {
      return res.status(403).json({ error: 'csrf_token_invalid' });
    }
    return next();
  };
}
