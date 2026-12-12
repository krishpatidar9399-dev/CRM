import 'dotenv/config';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const runtimeUrl = process.env.DATABASE_URL;
if (!runtimeUrl) {
  console.error('DATABASE_URL is required for Prisma migrations.');
  process.exit(1);
}

let migrationUrl: string;
try {
  const parsed = new URL(runtimeUrl);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
  }
  // Keep only one URL in configuration. Neon migrations need a direct endpoint,
  // so derive its hostname in memory from the pooled runtime URL.
  parsed.hostname = parsed.hostname.replace(/-pooler(?=\.|$)/, '');
  migrationUrl = parsed.toString();
} catch (err) {
  console.error(err instanceof Error ? err.message : 'DATABASE_URL must be a valid PostgreSQL connection URL.');
  process.exit(1);
}

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const prismaCli = resolve(scriptDirectory, '../node_modules/prisma/build/index.js');
const migration = spawn(process.execPath, [prismaCli, 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: migrationUrl },
});

migration.on('error', (err) => {
  console.error('Could not start Prisma migration command:', err.message);
  process.exitCode = 1;
});

migration.on('exit', (code, signal) => {
  if (signal) {
    console.error(`Prisma migration command stopped by ${signal}.`);
    process.exitCode = 1;
  } else {
    process.exitCode = code ?? 1;
  }
});
