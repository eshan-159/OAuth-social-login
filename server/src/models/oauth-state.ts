import crypto from 'crypto';
import { queryOne, query } from '../db';
import { OAuthState, OAuthProvider } from './types';

export async function createOAuthState(
  provider: OAuthProvider,
  redirectUrl?: string
): Promise<string> {
  const state = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  await queryOne<OAuthState>(
    `INSERT INTO oauth_states (state, provider, redirect_url, expires_at)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [state, provider, redirectUrl || null, expiresAt]
  );

  return state;
}

export async function validateAndConsumeState(
  state: string,
  provider: OAuthProvider
): Promise<OAuthState | null> {
  const record = await queryOne<OAuthState>(
    `DELETE FROM oauth_states
     WHERE state = $1 AND provider = $2 AND expires_at > NOW()
     RETURNING *`,
    [state, provider]
  );

  return record;
}

export async function cleanupExpiredStates(): Promise<void> {
  await query('DELETE FROM oauth_states WHERE expires_at < NOW()');
}
