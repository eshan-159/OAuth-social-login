import { Request, Response, NextFunction } from 'express';
import { findOAuthAccountsByUserId } from '../models/user';
import { AppError } from '../middleware/error';

export async function getProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const oauthAccounts = await findOAuthAccountsByUserId(req.user.id);

    res.json({
      user: {
        id: req.user.id,
        email: req.user.email,
        name: req.user.name,
        avatar: req.user.avatar,
        created_at: req.user.created_at,
      },
      connectedProviders: oauthAccounts.map(a => ({
        provider: a.provider,
        connectedAt: a.created_at,
      })),
    });
  } catch (error) {
    next(error);
  }
}
