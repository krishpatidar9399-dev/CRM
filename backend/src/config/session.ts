import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import pg from 'pg';
import { env } from './env.js';

const PgSessionStore = connectPgSimple(session);

const pgPool = new pg.Pool({
  connectionString: env.DATABASE_URL,
});

export const sessionMiddleware = session({
  store: new PgSessionStore({
    pool: pgPool,
    tableName: 'user_sessions',
    createTableIfMissing: true,
  }),
  name: 'crm.sid',
  secret: env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
  },
});
