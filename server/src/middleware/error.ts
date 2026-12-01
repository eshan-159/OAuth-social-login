import type { NextFunction, Request, Response } from 'express';
import type { Logger } from '../logger';

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: 'not_found' });
}

/** Never leaks internals to the client. */
export function errorHandler(logger: Logger) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    logger.error({ err, path: req.path }, 'unhandled error');
    if (res.headersSent) return;
    res.status(500).json({ error: 'internal_error' });
  };
}
