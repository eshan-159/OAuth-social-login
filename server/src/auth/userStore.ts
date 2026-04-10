import type { PoolClient } from 'pg';

export type UserRow = {
  id: string;
  email: string;
  name: string | null;
  created_at: string;
};

export async function lockUserByEmail(client: PoolClient, email: string): Promise<UserRow | null> {
  const res = await client.query<UserRow>(
    'SELECT id, email, name, created_at FROM users WHERE lower(email) = lower($1) FOR UPDATE',
    [email]
  );
  return res.rows[0] ?? null;
}

export async function insertUser(client: PoolClient, email: string, name: string | null): Promise<UserRow> {
  const res = await client.query<UserRow>(
    'INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id, email, name, created_at',
    [email, name]
  );
  return res.rows[0]!;
}

export async function findOAuthAccountForUpdate(
  client: PoolClient,
  provider: 'google' | 'github',
  providerUserId: string
): Promise<{ user_id: string } | null> {
  const res = await client.query<{ user_id: string }>(
    'SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2 FOR UPDATE',
    [provider, providerUserId]
  );
  return res.rows[0] ?? null;
}

export async function linkOAuthAccount(
  client: PoolClient,
  userId: string,
  provider: 'google' | 'github',
  providerUserId: string
): Promise<void> {
  await client.query(
    'INSERT INTO oauth_accounts (user_id, provider, provider_user_id) VALUES ($1, $2, $3) ON CONFLICT (provider, provider_user_id) DO NOTHING',
    [userId, provider, providerUserId]
  );
}

export async function getUserById(client: PoolClient, userId: string): Promise<UserRow | null> {
  const res = await client.query<UserRow>('SELECT id, email, name, created_at FROM users WHERE id = $1', [userId]);
  return res.rows[0] ?? null;
}
