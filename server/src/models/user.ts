import { query, queryOne } from '../db';
import { User, OAuthAccount, OAuthProvider, OAuthUserProfile } from './types';

export async function findUserById(id: string): Promise<User | null> {
  return queryOne<User>('SELECT * FROM users WHERE id = $1', [id]);
}

export async function findUserByEmail(email: string): Promise<User | null> {
  return queryOne<User>('SELECT * FROM users WHERE email = $1', [email]);
}

export async function createUser(email: string, name: string | null, avatar: string | null): Promise<User> {
  const result = await queryOne<User>(
    'INSERT INTO users (email, name, avatar) VALUES ($1, $2, $3) RETURNING *',
    [email, name, avatar]
  );
  return result!;
}

export async function updateUser(id: string, updates: Partial<Pick<User, 'name' | 'avatar'>>): Promise<User | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (updates.name !== undefined) {
    fields.push(`name = $${paramIndex++}`);
    values.push(updates.name);
  }
  if (updates.avatar !== undefined) {
    fields.push(`avatar = $${paramIndex++}`);
    values.push(updates.avatar);
  }

  if (fields.length === 0) return findUserById(id);

  values.push(id);
  return queryOne<User>(
    `UPDATE users SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
    values
  );
}

export async function findOAuthAccount(
  provider: OAuthProvider,
  providerUserId: string
): Promise<OAuthAccount | null> {
  return queryOne<OAuthAccount>(
    'SELECT * FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2',
    [provider, providerUserId]
  );
}

export async function findOAuthAccountsByUserId(userId: string): Promise<OAuthAccount[]> {
  return query<OAuthAccount>(
    'SELECT * FROM oauth_accounts WHERE user_id = $1',
    [userId]
  );
}

export async function upsertOAuthAccount(
  userId: string,
  profile: OAuthUserProfile
): Promise<OAuthAccount> {
  const result = await queryOne<OAuthAccount>(
    `INSERT INTO oauth_accounts (user_id, provider, provider_user_id, access_token, refresh_token, token_expires_at, profile_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (provider, provider_user_id)
     DO UPDATE SET
       access_token = EXCLUDED.access_token,
       refresh_token = COALESCE(EXCLUDED.refresh_token, oauth_accounts.refresh_token),
       token_expires_at = EXCLUDED.token_expires_at,
       profile_data = EXCLUDED.profile_data
     RETURNING *`,
    [
      userId,
      profile.provider,
      profile.providerUserId,
      profile.accessToken,
      profile.refreshToken || null,
      profile.tokenExpiresAt || null,
      JSON.stringify(profile.rawProfile),
    ]
  );
  return result!;
}

export async function findOrCreateUser(profile: OAuthUserProfile): Promise<{ user: User; isNew: boolean }> {
  // Check if OAuth account already exists
  const existingAccount = await findOAuthAccount(profile.provider, profile.providerUserId);

  if (existingAccount) {
    const user = await findUserById(existingAccount.user_id);
    if (user) {
      // Update OAuth tokens
      await upsertOAuthAccount(user.id, profile);
      return { user, isNew: false };
    }
  }

  // Check if user with same email exists (link accounts)
  const existingUser = await findUserByEmail(profile.email);
  if (existingUser) {
    await upsertOAuthAccount(existingUser.id, profile);
    return { user: existingUser, isNew: false };
  }

  // Create new user
  const newUser = await createUser(profile.email, profile.name, profile.avatar);
  await upsertOAuthAccount(newUser.id, profile);
  return { user: newUser, isNew: true };
}
