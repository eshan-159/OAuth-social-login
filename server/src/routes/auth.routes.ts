import { Router } from 'express';
import {
  initiateOAuth,
  handleOAuthCallback,
  getMe,
  logout,
  refreshToken,
  getProviders,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

// Get list of available providers
router.get('/providers', getProviders);

// OAuth initiation - redirects to provider
router.get('/:provider', initiateOAuth);

// OAuth callback - handles code exchange
router.get('/:provider/callback', handleOAuthCallback);

// Apple uses form_post response mode
router.post('/apple/callback', handleOAuthCallback);

// Authenticated routes
router.get('/me', authenticate, getMe as never);
router.post('/logout', authenticate, logout as never);
router.post('/refresh-token', refreshToken);

export default router;
