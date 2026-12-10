import { Request, Response, NextFunction } from 'express';

/**
 * Verifies that a user is attached to the request by session middleware.
 * Once PostgreSQL-backed sessions are enabled, req.user will be populated from the session.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({
      ok: false,
      message: 'Authentication required. Please sign in.',
    });
    return;
  }

  if (!req.user.isActive) {
    res.status(403).json({
      ok: false,
      message: 'Your account is deactivated. Contact your administrator.',
    });
    return;
  }

  next();
}

/**
 * Restricts route access to Admin accounts only.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.session?.impersonatorUserId) {
    res.status(403).json({ ok: false, message: 'Return to the Admin account before using Admin controls.' });
    return;
  }
  if (!req.user) {
    res.status(401).json({
      ok: false,
      message: 'Authentication required.',
    });
    return;
  }

  if (req.user.role !== 'ADMIN') {
    res.status(403).json({
      ok: false,
      message: `Admin access required. Current account role: ${req.user.role}. Sign in with an Admin account.`,
    });
    return;
  }

  next();
}

/**
 * Restricts route access to Normal Users with an assigned Main Group (B2B or B2C).
 */
export function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({
      ok: false,
      message: 'Authentication required.',
    });
    return;
  }

  if (req.user.role !== 'USER' || !req.user.mainGroup) {
    res.status(403).json({
      ok: false,
      message: 'User account with an assigned main group is required.',
    });
    return;
  }

  next();
}
