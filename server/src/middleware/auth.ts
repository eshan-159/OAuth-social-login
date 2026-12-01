import type { NextFunction, Request, Response } from 'express';
import type { Env } from '../config';
import { COOKIES } from '../services/cookies';
import { type AccessClaims, verifyAccessToken } from '../services/tokens.service';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AccessClaims;
  }
}

/** Accepts the access token from the httpOnly cookie or an `Authorization: Bearer` header. */
export function requireAuth(env: Env) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : (req.cookies?.[COOKIES.access] as string | undefined);
    if (!token) return res.status(401).json({ error: 'unauthenticated' });
    try {
      req.auth = verifyAccessToken(env, token);
      return next();
    } catch {
      return res.status(401).json({ error: 'invalid_or_expired_token' });
    }
  };
}
