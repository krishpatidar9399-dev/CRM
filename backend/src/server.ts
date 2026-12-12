import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { sessionPool } from './config/session.js';

async function start() {
  await Promise.all([prisma.$connect(), sessionPool.query('SELECT 1')]);

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`CRM backend listening on http://localhost:${env.PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; closing CRM backend connections.`);

    const forceClose = setTimeout(() => server.closeAllConnections(), 15_000);
    forceClose.unref();
    server.close(async (error) => {
      clearTimeout(forceClose);
      const results = await Promise.allSettled([prisma.$disconnect(), sessionPool.end()]);
      if (error || results.some((result) => result.status === 'rejected')) {
        console.error('Error while closing CRM backend connections.', error);
        process.exitCode = 1;
      }
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch(async (err) => {
  console.error('CRM backend could not start. Confirm the database URLs and database availability.', err);
  await Promise.allSettled([prisma.$disconnect(), sessionPool.end()]);
  process.exitCode = 1;
});
