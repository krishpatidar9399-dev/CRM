import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma.js';

/**
 * Loads the logged-in user from the PostgreSQL session and attaches it to req.user.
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

    next();
  } catch (err) {
    next(err);
  }
}
