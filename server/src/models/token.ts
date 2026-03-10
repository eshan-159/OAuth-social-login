import crypto from 'crypto';
import { query, queryOne } from '../db';
import { RefreshToken } from './types';

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createRefreshToken(
  userId: string,
  tokenHash: string,
  familyId: string,
  expiresAt: Date
): Promise<RefreshToken> {
  const result = await queryOne<RefreshToken>(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [userId, tokenHash, familyId, expiresAt]
  );
  return result!;
}

export async function findRefreshTokenByHash(tokenHash: string): Promise<RefreshToken | null> {
  return queryOne<RefreshToken>(
    'SELECT * FROM refresh_tokens WHERE token_hash = $1',
    [tokenHash]
  );
}

export async function revokeRefreshToken(id: string, replacedById?: string): Promise<void> {
  await query(
    'UPDATE refresh_tokens SET revoked = TRUE, replaced_by = $2 WHERE id = $1',
    [id, replacedById || null]
  );
}

export async function revokeTokenFamily(familyId: string): Promise<void> {
  await query(
    'UPDATE refresh_tokens SET revoked = TRUE WHERE family_id = $1',
    [familyId]
  );
}

export async function revokeAllUserTokens(userId: string): Promise<void> {
  await query(
    'UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = $1',
    [userId]
  );
}

export async function cleanupExpiredTokens(): Promise<void> {
  await query('DELETE FROM refresh_tokens WHERE expires_at < NOW()');
}
