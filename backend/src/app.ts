import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { sessionMiddleware } from './config/session.js';
import healthRoutes from './routes/health.routes.js';
import { attachSessionUser } from './middleware/sessionUser.middleware.js';
import apiRoutes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';

export function createApp() {
  const app = express();

  // Railway terminates HTTPS at its proxy; trust its forwarded protocol so
  // express-session can set Secure cookies for production requests.
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    })
  );

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Keep health checks reachable even when the session store is unavailable.
  app.use('/api/health', healthRoutes);

  app.use(sessionMiddleware);
  app.use(attachSessionUser);

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
