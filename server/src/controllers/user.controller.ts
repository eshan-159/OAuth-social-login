import type { Request, Response } from 'express';
import type { Pool } from 'pg';
import { getConnectedProviders, getUser } from '../services/users.service';

export function userController(pool: Pool) {
  return {
    /** GET /user/profile */
    async profile(req: Request, res: Response) {
      const user = await getUser(pool, req.auth!.sub);
      if (!user) return res.status(401).json({ error: 'unauthenticated' });
      return res.json({ user, connectedProviders: await getConnectedProviders(pool, user.id) });
    },
  };
}
