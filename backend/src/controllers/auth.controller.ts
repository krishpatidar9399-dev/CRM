import { Request, Response, NextFunction } from 'express';
import argon2 from 'argon2';
import { prisma } from '../config/prisma.js';
import type { LoginInput } from '../validators/auth.validator.js';

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { identifier, password } = req.body as LoginInput;
    const candidates = identifier.includes('@')
      ? [await prisma.user.findUnique({ where: { email: identifier.toLowerCase() } })].filter(
          (user): user is NonNullable<typeof user> => user !== null
        )
      : await prisma.user.findMany({
          where: { name: { equals: identifier, mode: 'insensitive' } },
        });

    const matchingUsers = [];
    for (const candidate of candidates) {
      if (await argon2.verify(candidate.passwordHash, password)) matchingUsers.push(candidate);
    }

    if (matchingUsers.length > 1) {
      res.status(409).json({
        ok: false,
        message: 'More than one account has this name. Please sign in with your email address.',
      });
      return;
    }

    const user = matchingUsers[0];
    if (!user) {
      res.status(401).json({ ok: false, message: 'Invalid name/email or password.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        ok: false,
        message: 'Your account is deactivated. Please contact your administrator.',
      });
      return;
    }

    req.session.userId = user.id;
    req.session.save((err) => {
      if (err) {
        next(err);
        return;
      }

      res.json({
        ok: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          mainGroup: user.mainGroup,
          isActive: user.isActive,
        },
      });
    });
  } catch (err) {
    next(err);
  }
}

export function logout(req: Request, res: Response, next: NextFunction) {
  req.session.destroy((err) => {
    if (err) {
      next(err);
      return;
    }
    res.clearCookie('crm.sid');
    res.json({ ok: true, message: 'Logged out successfully.' });
  });
}

export function getMe(req: Request, res: Response) {
  res.json({
    ok: true,
    user: req.user ?? null,
    impersonation: req.impersonatorAdmin
      ? { adminId: req.impersonatorAdmin.id, adminName: req.impersonatorAdmin.name }
      : null,
  });
}

export async function stopImpersonation(req: Request, res: Response, next: NextFunction) {
  try {
    const adminId = req.session?.impersonatorUserId;
    if (!adminId) {
      res.status(400).json({ ok: false, message: 'This session is not impersonating a user.' });
      return;
    }

    const admin = await prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, name: true, email: true, role: true, mainGroup: true, isActive: true },
    });
    if (!admin || admin.role !== 'ADMIN' || !admin.isActive) {
      req.session.destroy((err) => {
        if (err) {
          next(err);
          return;
        }
        res.clearCookie('crm.sid');
        res.status(403).json({ ok: false, message: 'Admin account is unavailable. Please sign in again.' });
      });
      return;
    }

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'ADMIN_CLOSED_USER_ACCOUNT',
        entityType: 'User',
        entityId: req.session.userId ?? null,
        details: { adminName: admin.name },
      },
    });

    req.session.userId = admin.id;
    delete req.session.impersonatorUserId;
    req.session.save((err) => {
      if (err) {
        next(err);
        return;
      }
      res.json({
        ok: true,
        user: {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
          mainGroup: admin.mainGroup,
          isActive: admin.isActive,
        },
      });
    });
  } catch (err) {
    next(err);
  }
}
