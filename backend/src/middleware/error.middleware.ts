import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    ok: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof multer.MulterError) {
    res.status(400).json({
      ok: false,
      message: err.code === 'LIMIT_FILE_SIZE' ? 'File size exceeds 10 MB limit.' : err.message,
    });
    return;
  }

  if (err.message === 'Only .xlsx and .csv files are allowed.') {
    res.status(400).json({ ok: false, message: err.message });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({
    ok: false,
    message: env.NODE_ENV === 'production' ? 'Internal server error.' : err.message || 'Internal server error',
  });
}
