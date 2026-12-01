import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Pool, PoolClient } from 'pg';
import type { Env } from '../config';
import { withTransaction } from '../db/pool';
import { randomToken } from './pkce';

export interface AccessClaims {
  sub: string;
  email: string;
}

export function signAccessToken(env: Env, claims: AccessClaims): string {
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

export function verifyAccessToken(env: Env, token: string): AccessClaims {
  const p = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
  if (typeof p !== 'object' || typeof p.sub !== 'string' || typeof p.email !== 'string') {
    throw new Error('invalid access token');
  }
  return { sub: p.sub, email: p.email };
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  familyId: string;
}

async function insertRefresh(c: PoolClient | Pool, env: Env, userId: string, familyId: string) {
  const raw = randomToken(48);
  const r = await c.query<{ id: string }>(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(secs => $4)) RETURNING id`,
    [userId, hashToken(raw), familyId, env.REFRESH_TOKEN_TTL_SECONDS],
  );
  return { raw, id: r.rows[0].id };
}

/** Start a new token family (on login). */
export async function issueTokens(pool: Pool, env: Env, user: AccessClaims): Promise<TokenPair> {
  const familyId = crypto.randomUUID();
  const { raw } = await insertRefresh(pool, env, user.sub, familyId);
  return { accessToken: signAccessToken(env, user), refreshToken: raw, familyId };
}

export type RotateResult =
  | { ok: true; tokens: TokenPair }
  | { ok: false; reason: 'unknown' | 'expired' | 'reused' };

/**
 * Rotate a refresh token. The presented token is revoked and replaced by a new one
 * in the same family. If the presented token was already revoked, it has been
 * stolen or replayed: the whole family is revoked.
 */
export async function rotateRefreshToken(pool: Pool, env: Env, presented: string): Promise<RotateResult> {
  return withTransaction(pool, async (c) => {
    const r = await c.query<{ id: string; user_id: string; family_id: string; revoked: boolean; expired: boolean; email: string }>(
      `SELECT t.id, t.user_id, t.family_id, t.revoked, t.expires_at <= now() AS expired, u.email
       FROM refresh_tokens t JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = $1 FOR UPDATE OF t`,
      [hashToken(presented)],
    );
    const row = r.rows[0];
    if (!row) return { ok: false, reason: 'unknown' } as const;
    if (row.revoked) {
      await c.query('UPDATE refresh_tokens SET revoked = true WHERE family_id = $1', [row.family_id]);
      return { ok: false, reason: 'reused' } as const;
    }
    if (row.expired) return { ok: false, reason: 'expired' } as const;

    const next = await insertRefresh(c, env, row.user_id, row.family_id);
    await c.query('UPDATE refresh_tokens SET revoked = true, replaced_by = $2 WHERE id = $1', [row.id, next.id]);
    return {
      ok: true,
      tokens: {
        accessToken: signAccessToken(env, { sub: row.user_id, email: row.email }),
        refreshToken: next.raw,
        familyId: row.family_id,
      },
    } as const;
  });
}

/** Revoke the family a refresh token belongs to (logout). Returns true if a family was found. */
export async function revokeFamilyOf(pool: Pool, presented: string): Promise<boolean> {
  const r = await pool.query(
    `UPDATE refresh_tokens SET revoked = true
     WHERE family_id = (SELECT family_id FROM refresh_tokens WHERE token_hash = $1)`,
    [hashToken(presented)],
  );
  return (r.rowCount ?? 0) > 0;
}
