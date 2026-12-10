import { Response } from 'express';

/**
 * Standard response for endpoints that require PostgreSQL + Prisma.
 * Keeps API structure ready without faking persistence or authentication.
 */
export function sendDatabasePending(res: Response, feature: string) {
  res.status(501).json({
    ok: false,
    message: `${feature} is not active yet because PostgreSQL and Prisma are not configured.`,
  });
}
