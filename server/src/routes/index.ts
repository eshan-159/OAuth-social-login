import { Router } from 'express';
import type { RequestHandler } from 'express';
import { authController, type AuthDeps } from '../controllers/auth.controller';
import { userController } from '../controllers/user.controller';
import { requireAuth } from '../middleware/auth';
import { csrfProtection, issueCsrf } from '../middleware/csrf';

export function buildRoutes(deps: AuthDeps, authLimiter: RequestHandler): Router {
  const router = Router();
  const auth = authController(deps);
  const users = userController(deps.pool);
  const authed = requireAuth(deps.env);
  const csrf = csrfProtection(deps.env);

  router.get('/health', async (_req, res) => {
    await deps.pool.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  router.use('/auth', authLimiter);
  router.get('/auth/providers', auth.listProviders);
  router.get('/auth/csrf', issueCsrf(deps.env));
  router.get('/auth/me', authed, auth.me);
  router.post('/auth/refresh', csrf, auth.refresh);
  router.post('/auth/logout', csrf, auth.logout);
  router.get('/auth/:provider', auth.start);
  router.get('/auth/:provider/callback', auth.callback);

  router.get('/user/profile', authed, users.profile);
  return router;
}
