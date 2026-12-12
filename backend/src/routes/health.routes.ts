import { Router, Request, Response } from 'express';
import { prisma } from '../config/prisma.js';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, service: 'crm-backend', database: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('Database readiness check failed:', err);
    res.status(503).json({ ok: false, service: 'crm-backend', database: 'unavailable', timestamp: new Date().toISOString() });
  }
});

export default router;
