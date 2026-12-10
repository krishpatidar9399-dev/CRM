import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';

/**
 * Loads the logged-in user from the PostgreSQL session and attaches it to req.user.
 * In development mode without an active session, falls back to the seeded Admin/B2B user
 * so Admin and User panels can be used directly without ID/password login.
 */
export async function attachSessionUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const userId = req.session?.userId;
    if (userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          mainGroup: true,
          isActive: true,
        },
      });

      if (user && user.isActive) {
        req.user = user;
      }
      if (req.session?.impersonatorUserId) {
        const impersonator = await prisma.user.findUnique({
          where: { id: req.session.impersonatorUserId },
          select: { id: true, name: true, role: true, isActive: true },
        });
        if (impersonator) {
          req.impersonatorAdmin = { id: impersonator.id, name: impersonator.name };
        }
      }
      next();
      return;
    }

    if (env.NODE_ENV === 'development') {
      const fallbackEmail = req.path.startsWith('/api/admin')
        ? 'admin@crm.local'
        : req.path.startsWith('/api/user')
          ? 'b2b@crm.local'
          : null;

      if (fallbackEmail) {
        const fallbackUser = await prisma.user.findUnique({
          where: { email: fallbackEmail },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            mainGroup: true,
            isActive: true,
          },
        });
        if (fallbackUser && fallbackUser.isActive) {
          req.user = fallbackUser;
        }
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}
