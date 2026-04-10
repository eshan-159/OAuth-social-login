import jwt from 'jsonwebtoken';
import type { Env } from '../config';

export type SessionClaims = {
  sub: string;
  email: string;
};

export function signSession(env: Env, claims: SessionClaims): string {
  return jwt.sign(claims, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.SESSION_TTL_SECONDS,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE
  });
}

export function verifySession(env: Env, token: string): SessionClaims {
  const payload = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE
  });

  if (typeof payload !== 'object' || payload === null) {
    throw new Error('Invalid session');
  }

  const sub = (payload as any).sub;
  const email = (payload as any).email;
  if (typeof sub !== 'string' || typeof email !== 'string') {
    throw new Error('Invalid session');
  }
  return { sub, email };
}
