import { Request, Response, NextFunction } from 'express';
import { OAuthProvider } from '../models/types';
import { getOAuthProvider, SUPPORTED_PROVIDERS } from '../auth';
import { createOAuthState, validateAndConsumeState } from '../models/oauth-state';
import { findOrCreateUser } from '../models/user';
import { generateTokenPair } from '../services/jwt.service';
import { revokeAllUserTokens } from '../models/token';
import { config } from '../config';
import { AppError } from '../middleware/error';

function setTokenCookies(res: Response, accessToken: string, refreshToken: string): void {
  const cookieOptions = {
    httpOnly: true,
    secure: config.cookies.secure,
    sameSite: config.cookies.sameSite,
    path: '/',
  };

  res.cookie('access_token', accessToken, {
    ...cookieOptions,
    maxAge: 15 * 60 * 1000, // 15 minutes
  });

  res.cookie('refresh_token', refreshToken, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/auth/refresh-token', // Restrict refresh token to refresh endpoint
  });
}

function clearTokenCookies(res: Response): void {
  res.clearCookie('access_token', { path: '/' });
  res.clearCookie('refresh_token', { path: '/auth/refresh-token' });
}

function isValidProvider(provider: string): provider is OAuthProvider {
  return SUPPORTED_PROVIDERS.includes(provider as OAuthProvider);
}

export async function initiateOAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { provider } = req.params;

    if (!isValidProvider(provider)) {
      throw new AppError(`Unsupported provider: ${provider}`, 400);
    }

    const oauthService = getOAuthProvider(provider);
    const state = await createOAuthState(provider, req.query.redirect as string);
    const authUrl = oauthService.getAuthorizationUrl(state);

    res.redirect(authUrl);
  } catch (error) {
    next(error);
  }
}

export async function handleOAuthCallback(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { provider } = req.params;

    if (!isValidProvider(provider)) {
      throw new AppError(`Unsupported provider: ${provider}`, 400);
    }

    const code = (req.query.code || req.body?.code) as string;
    const state = (req.query.state || req.body?.state) as string;

    if (!code || !state) {
      throw new AppError('Missing code or state parameter', 400);
    }

    // Validate CSRF state
    const stateRecord = await validateAndConsumeState(state, provider);
    if (!stateRecord) {
      throw new AppError('Invalid or expired state parameter', 400);
    }

    // Exchange code for user profile
    const oauthService = getOAuthProvider(provider);
    const profile = await oauthService.exchangeCode(code);

    if (!profile.email) {
      throw new AppError('Email is required but was not provided by the OAuth provider', 400);
    }

    // Find or create user
    const { user } = await findOrCreateUser(profile);

    // Generate JWT tokens
    const tokens = await generateTokenPair(user);

    // Set secure cookies
    setTokenCookies(res, tokens.accessToken, tokens.refreshToken);

    // Redirect to frontend
    const redirectUrl = stateRecord.redirect_url || config.clientUrl;
    res.redirect(`${redirectUrl}/auth/callback?success=true`);
  } catch (error) {
    // Redirect to frontend with error
    res.redirect(`${config.clientUrl}/auth/callback?error=authentication_failed`);
  }
}

export async function getMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    res.json({
      user: {
        id: req.user.id,
        email: req.user.email,
        name: req.user.name,
        avatar: req.user.avatar,
        created_at: req.user.created_at,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user) {
      await revokeAllUserTokens(req.user.id);
    }
    clearTokenCookies(res);
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
}

export async function refreshToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.cookies?.refresh_token || req.body?.refreshToken;

    if (!token) {
      throw new AppError('Refresh token required', 400);
    }

    // Import here to avoid circular dependency
    const { rotateRefreshToken } = await import('../services/jwt.service');
    const { findUserById } = await import('../models/user');
    const { hashToken, findRefreshTokenByHash } = await import('../models/token');

    const tokenHash = hashToken(token);
    const storedToken = await findRefreshTokenByHash(tokenHash);

    if (!storedToken) {
      throw new AppError('Invalid refresh token', 401);
    }

    const user = await findUserById(storedToken.user_id);
    if (!user) {
      throw new AppError('User not found', 401);
    }

    const newTokens = await rotateRefreshToken(token, user);
    if (!newTokens) {
      clearTokenCookies(res);
      throw new AppError('Invalid or revoked refresh token', 401);
    }

    setTokenCookies(res, newTokens.accessToken, newTokens.refreshToken);

    res.json({
      accessToken: newTokens.accessToken,
      message: 'Token refreshed successfully',
    });
  } catch (error) {
    next(error);
  }
}

export async function getProviders(
  _req: Request,
  res: Response
): Promise<void> {
  res.json({
    providers: SUPPORTED_PROVIDERS.map(p => ({
      name: p,
      authUrl: `${config.serverUrl}/auth/${p}`,
    })),
  });
}
