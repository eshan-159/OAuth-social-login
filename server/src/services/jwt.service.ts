import jwt, { SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { User, TokenPair, JwtPayload } from '../models/types';
import {
  createRefreshToken,
  findRefreshTokenByHash,
  revokeRefreshToken,
  revokeTokenFamily,
  hashToken,
} from '../models/token';

export function generateAccessToken(user: User): string {
  const options: SignOptions = { expiresIn: config.jwt.accessExpiry as any };
  return jwt.sign(
    { sub: user.id, email: user.email },
    config.jwt.accessSecret,
    options
  );
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, config.jwt.accessSecret) as JwtPayload;
}

export async function generateTokenPair(user: User, existingFamilyId?: string): Promise<TokenPair> {
  const accessToken = generateAccessToken(user);
  const refreshTokenRaw = crypto.randomBytes(40).toString('hex');
  const refreshTokenHashed = hashToken(refreshTokenRaw);
  const familyId = existingFamilyId || uuidv4();

  const expiresAt = new Date();
  // Parse JWT_REFRESH_EXPIRY (e.g., "7d")
  const match = config.jwt.refreshExpiry.match(/^(\d+)([smhd])$/);
  if (match) {
    const value = parseInt(match[1], 10);
    const unit = match[2];
    switch (unit) {
      case 's': expiresAt.setSeconds(expiresAt.getSeconds() + value); break;
      case 'm': expiresAt.setMinutes(expiresAt.getMinutes() + value); break;
      case 'h': expiresAt.setHours(expiresAt.getHours() + value); break;
      case 'd': expiresAt.setDate(expiresAt.getDate() + value); break;
    }
  } else {
    expiresAt.setDate(expiresAt.getDate() + 7); // default 7 days
  }

  await createRefreshToken(user.id, refreshTokenHashed, familyId, expiresAt);

  return { accessToken, refreshToken: refreshTokenRaw };
}

export async function rotateRefreshToken(oldRefreshTokenRaw: string, user: User): Promise<TokenPair | null> {
  const tokenHash = hashToken(oldRefreshTokenRaw);
  const storedToken = await findRefreshTokenByHash(tokenHash);

  if (!storedToken) {
    return null;
  }

  // Check if token is revoked (potential reuse attack)
  if (storedToken.revoked) {
    // Revoke entire family - potential token theft
    await revokeTokenFamily(storedToken.family_id);
    return null;
  }

  // Check expiration
  if (new Date(storedToken.expires_at) < new Date()) {
    return null;
  }

  // Check user ownership
  if (storedToken.user_id !== user.id) {
    return null;
  }

  // Generate new token pair
  const newPair = await generateTokenPair(user, storedToken.family_id);

  // Revoke old token
  const newTokenHash = hashToken(newPair.refreshToken);
  const newStoredToken = await findRefreshTokenByHash(newTokenHash);
  await revokeRefreshToken(storedToken.id, newStoredToken?.id);

  return newPair;
}
