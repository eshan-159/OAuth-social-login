import type { Request, Response } from 'express';
import validator from 'validator';
import type { Env } from '../config';
import { logger } from '../logger';
import { withTransaction, pool } from '../db';
import { oauthTempCookieOptions, sessionCookieOptions, clearCookieOptions } from '../security/cookies';
import { generateCodeVerifier, codeChallengeS256, generateState, timingSafeEqual } from '../security/pkce';
import { signSession, verifySession } from '../security/jwt';
import { fetchGoogleProfile } from './google';
import { fetchGitHubProfile } from './github';
import { googleAuthUrl } from './google';
import { githubAuthUrl } from './github';
import {
  findOAuthAccountForUpdate,
  insertUser,
  linkOAuthAccount,
  lockUserByEmail,
  getUserById,
  type UserRow
} from './userStore';

function isValidVerifiedEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  return validator.isEmail(normalized);
}

function redirectFailure(env: Env, res: Response): void {
  // Do not leak reason; keep it generic.
  res.redirect(`${env.CLIENT_URL}/login?error=oauth_failed`);
}

async function upsertAndLinkUser(
  env: Env,
  provider: 'google' | 'github',
  providerUserId: string,
  email: string,
  name: string | null
): Promise<UserRow> {
  return withTransaction(async (client) => {
    // Prevent account takeover: provider_user_id must not be linked to another user.
    const existingAccount = await findOAuthAccountForUpdate(client, provider, providerUserId);

    // Lock user row by email. If missing, create safely.
    let user = await lockUserByEmail(client, email);
    if (!user) {
      try {
        user = await insertUser(client, email, name);
        logger.info({ provider, email }, 'user auto-signed-up');
      } catch (err: any) {
        // Unique violation: another transaction inserted the user. Re-lock.
        if (err?.code === '23505') {
          user = await lockUserByEmail(client, email);
        } else {
          throw err;
        }
      }
    } else {
      logger.info({ provider, email }, 'user signed-in');
    }

    if (!user) throw new Error('User resolution failed');

    if (existingAccount && existingAccount.user_id !== user.id) {
      logger.warn({ provider, providerUserId, email }, 'oauth account already linked to different user');
      throw new Error('Account linking not allowed');
    }

    if (!existingAccount) {
      logger.info({ provider, email }, 'linking oauth account');
      await linkOAuthAccount(client, user.id, provider, providerUserId);
    }

    return user;
  });
}

function getStateCookieName(provider: 'google' | 'github'): string {
  return `oauth_state_${provider}`;
}

function getVerifierCookieName(provider: 'google' | 'github'): string {
  return `oauth_verifier_${provider}`;
}

export function startOAuth(env: Env, provider: 'google' | 'github') {
  return async (req: Request, res: Response) => {
    const state = generateState();
    const verifier = generateCodeVerifier();
    const challenge = codeChallengeS256(verifier);

    res.cookie(getStateCookieName(provider), state, oauthTempCookieOptions(env));
    res.cookie(getVerifierCookieName(provider), verifier, oauthTempCookieOptions(env));

    const url = provider === 'google' ? googleAuthUrl(env, state, challenge) : githubAuthUrl(env, state, challenge);

    logger.info({ provider, ip: req.ip }, 'login attempt');
    res.redirect(url);
  };
}

export function oauthCallback(env: Env, provider: 'google' | 'github') {
  return async (req: Request, res: Response) => {
    try {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';

      const stateCookie = req.cookies?.[getStateCookieName(provider)] as string | undefined;
      const verifierCookie = req.cookies?.[getVerifierCookieName(provider)] as string | undefined;

      // Clear temp cookies ASAP.
      res.clearCookie(getStateCookieName(provider), oauthTempCookieOptions(env));
      res.clearCookie(getVerifierCookieName(provider), oauthTempCookieOptions(env));

      if (!code || !state || !stateCookie || !verifierCookie) {
        logger.warn({ provider }, 'oauth callback missing params');
        return redirectFailure(env, res);
      }

      if (!timingSafeEqual(state, stateCookie)) {
        logger.warn({ provider }, 'oauth state mismatch');
        return redirectFailure(env, res);
      }

      const profile =
        provider === 'google'
          ? await fetchGoogleProfile(env, code, verifierCookie)
          : await fetchGitHubProfile(env, code, verifierCookie);

      const email = profile.email.trim().toLowerCase();
      const emailValid = isValidVerifiedEmail(email);

      if (!emailValid) {
        logger.warn({ provider }, 'invalid email');
        return redirectFailure(env, res);
      }

      if (provider === 'google' && profile.emailVerified !== true) {
        logger.warn({ provider, email }, 'google email not verified');
        return redirectFailure(env, res);
      }

      // GitHub flow enforces primary+verified email in fetchGitHubProfile.

      const user = await upsertAndLinkUser(env, provider, profile.providerUserId, email, profile.name);
      const token = signSession(env, { sub: user.id, email: user.email });
      res.cookie(env.SESSION_COOKIE_NAME, token, sessionCookieOptions(env));

      return res.redirect(`${env.CLIENT_URL}/dashboard`);
    } catch (err) {
      logger.error({ err, provider }, 'oauth callback failed');
      return redirectFailure(env, res);
    }
  };
}

export async function me(env: Env, req: Request, res: Response) {
  try {
    const token = req.cookies?.[env.SESSION_COOKIE_NAME] as string | undefined;
    if (!token) return res.status(401).json({ error: 'unauthorized' });

    const claims = verifySession(env, token);

    const client = await pool.connect();
    try {
      const user = await getUserById(client, claims.sub);
      if (!user) return res.status(401).json({ error: 'unauthorized' });

      return res.json({ id: user.id, email: user.email, name: user.name, createdAt: user.created_at });
    } finally {
      client.release();
    }
  } catch {
    return res.status(401).json({ error: 'unauthorized' });
  }
}

export function logout(env: Env) {
  return async (_req: Request, res: Response) => {
    res.clearCookie(env.SESSION_COOKIE_NAME, clearCookieOptions(env));
    res.status(204).send();
  };
}
