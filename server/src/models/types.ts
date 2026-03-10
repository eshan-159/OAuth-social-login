export interface User {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface OAuthAccount {
  id: string;
  user_id: string;
  provider: OAuthProvider;
  provider_user_id: string;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: Date | null;
  profile_data: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
}

export interface RefreshToken {
  id: string;
  user_id: string;
  token_hash: string;
  family_id: string;
  expires_at: Date;
  revoked: boolean;
  replaced_by: string | null;
  created_at: Date;
}

export interface OAuthState {
  id: string;
  state: string;
  provider: OAuthProvider;
  redirect_url: string | null;
  expires_at: Date;
  created_at: Date;
}

export type OAuthProvider = 'google' | 'github' | 'facebook' | 'apple' | 'microsoft';

export interface OAuthUserProfile {
  provider: OAuthProvider;
  providerUserId: string;
  email: string;
  name: string | null;
  avatar: string | null;
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: Date;
  rawProfile: Record<string, unknown>;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface JwtPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
}
