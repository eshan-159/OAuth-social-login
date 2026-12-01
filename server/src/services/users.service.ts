import type { Pool } from 'pg';
import { withTransaction } from '../db/pool';
import type { ProviderProfile } from './providers';

export interface User {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  created_at: Date;
}

export class AccountLinkError extends Error {}

const USER_COLS = 'id, email, name, avatar_url, created_at';

/**
 * Resolve the local user for a provider login.
 *
 * 1. Known (provider, provider_user_id) -> that user.
 * 2. Otherwise, if a user with the same email exists -> link the new provider to it.
 *    Only allowed because the provider asserted the email is verified.
 * 3. Otherwise create the user.
 */
export async function findOrCreateUser(pool: Pool, profile: ProviderProfile): Promise<User> {
  if (!profile.emailVerified) throw new AccountLinkError('provider email is not verified');
  const email = profile.email.trim().toLowerCase();

  return withTransaction(pool, async (c) => {
    const linked = await c.query<User>(
      `SELECT u.id, u.email, u.name, u.avatar_url, u.created_at FROM oauth_accounts a
       JOIN users u ON u.id = a.user_id WHERE a.provider = $1 AND a.provider_user_id = $2 FOR UPDATE OF u`,
      [profile.provider, profile.providerUserId],
    );
    if (linked.rows[0]) {
      const u = await c.query<User>(
        `UPDATE users SET name = COALESCE($2, name), avatar_url = COALESCE($3, avatar_url), updated_at = now()
         WHERE id = $1 RETURNING ${USER_COLS}`,
        [linked.rows[0].id, profile.name, profile.avatarUrl],
      );
      return u.rows[0];
    }

    // Insert-or-get on the case-insensitive unique email index (safe under concurrency).
    const user = (
      await c.query<User>(
        `INSERT INTO users (email, name, avatar_url) VALUES ($1, $2, $3)
         ON CONFLICT ((lower(email))) DO UPDATE SET updated_at = now()
         RETURNING ${USER_COLS}`,
        [email, profile.name, profile.avatarUrl],
      )
    ).rows[0];

    await c.query(
      `INSERT INTO oauth_accounts (user_id, provider, provider_user_id, email) VALUES ($1, $2, $3, $4)`,
      [user.id, profile.provider, profile.providerUserId, email],
    );
    return user;
  });
}

export async function getUser(pool: Pool, id: string): Promise<User | null> {
  const r = await pool.query<User>(`SELECT ${USER_COLS} FROM users WHERE id = $1`, [id]);
  return r.rows[0] ?? null;
}

export async function getConnectedProviders(pool: Pool, userId: string) {
  const r = await pool.query<{ provider: string; email: string; created_at: Date }>(
    'SELECT provider, email, created_at FROM oauth_accounts WHERE user_id = $1 ORDER BY created_at',
    [userId],
  );
  return r.rows.map((a) => ({ provider: a.provider, email: a.email, connectedAt: a.created_at }));
}
