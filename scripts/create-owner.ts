/**
 * Creates the farm owner's account, or resets its password if the email already exists.
 *   npm run owner:create
 * Reads OWNER_NAME, OWNER_EMAIL, OWNER_PASSWORD and (optional) OWNER_PHONE from .env.
 */
import '@server/lib/env';
import bcrypt from 'bcrypt';
import prisma from '@server/services/prisma';
import { MIN_PASSWORD, normalizeEmail, normalizePhone } from '@server/lib/identity';

async function main() {
  const name = process.env.OWNER_NAME?.trim() || 'Farm Owner';
  const email = normalizeEmail(process.env.OWNER_EMAIL || '');
  const password = process.env.OWNER_PASSWORD || '';
  const phone = process.env.OWNER_PHONE ? normalizePhone(process.env.OWNER_PHONE) : null;
  if (!email.includes('@')) throw new Error('Set OWNER_EMAIL in .env');
  if (password.length < MIN_PASSWORD) throw new Error(`Set OWNER_PASSWORD in .env (at least ${MIN_PASSWORD} characters)`);
  if (process.env.OWNER_PHONE && !phone) throw new Error('OWNER_PHONE is not a valid phone number, e.g. 0712345678');

  const data = { name, phone, password: await bcrypt.hash(password, 10), role: 'owner' as const, active: true };
  await prisma.user.upsert({ where: { email }, update: data, create: { email, ...data } });
  console.log(`Owner account ready: ${email}`);
}

main()
  .catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
