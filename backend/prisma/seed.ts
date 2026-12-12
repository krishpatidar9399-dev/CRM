import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (process.env.BOOTSTRAP_ADMIN_CONFIRM !== 'YES') {
    throw new Error('Set BOOTSTRAP_ADMIN_CONFIRM=YES to explicitly provision the initial administrator.');
  }
  if (!name || !email || !password || password.length < 12) {
    throw new Error('Provide BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, and a BOOTSTRAP_ADMIN_PASSWORD of at least 12 characters.');
  }

  const existingAdmin = await prisma.user.count({ where: { role: 'ADMIN' } });
  if (existingAdmin > 0) {
    throw new Error('An administrator already exists. This one-time bootstrap command will not modify existing accounts.');
  }

  const existingEmail = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingEmail) {
    throw new Error('The requested administrator email is already in use.');
  }

  const passwordHash = await argon2.hash(password);
  const admin = await prisma.user.create({
    data: { name, email, passwordHash, role: 'ADMIN', mainGroup: null, isActive: true },
    select: { id: true, email: true },
  });

  console.log(`Initial administrator provisioned: ${admin.email} (${admin.id}).`);
}

main()
  .catch((err) => {
    console.error('Administrator bootstrap failed:', err instanceof Error ? err.message : 'Unknown error');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
