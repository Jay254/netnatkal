/**
 * Creates the farm owner's account, or resets its password if the email already exists.
 *   npm run owner:create
 * Reads OWNER_NAME, OWNER_EMAIL, OWNER_PASSWORD and (optional) OWNER_PHONE from .env.
 */
import '@server/lib/env';
import bcrypt from 'bcrypt';
import { MIN_PASSWORD } from '@shared/schemas';
import { normalizeEmail, normalizePhone } from '@shared/phone';
import prisma from '@server/services/prisma';

async function main() {
  const name = process.env.OWNER_NAME?.trim() || 'Farm Owner';
  const email = normalizeEmail(process.env.OWNER_EMAIL || '');
  const password = process.env.OWNER_PASSWORD || '';
  const phone = process.env.OWNER_PHONE ? normalizePhone(process.env.OWNER_PHONE) : undefined;
  if (!email.includes('@')) throw new Error('Set OWNER_EMAIL in .env');
  if (password.length < MIN_PASSWORD) throw new Error(`Set OWNER_PASSWORD in .env (at least ${MIN_PASSWORD} characters)`);
  if (phone === null) throw new Error('OWNER_PHONE is not a valid phone number, e.g. 0712345678');

  const data = { name, phone, password: await bcrypt.hash(password, 10), role: 'owner' as const, active: true, mustChangePassword: false };
  await prisma.$transaction(async (tx) => {
    const owner = await tx.staff.upsert({ where: { email }, update: data, create: { email, ...data } });
    await tx.staffSession.deleteMany({ where: { staffId: owner.id } });
    await tx.auditEvent.create({ data: { staffId: owner.id, userName: name, action: 'Owner account set from the server', entity: 'staff', entityId: owner.id } });
  });
  console.log(`Owner account ready: ${email}`);
}

main()
  .catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
