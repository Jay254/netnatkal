import crypto from 'crypto';
import bcrypt from 'bcrypt';
import type { FastifyInstance } from 'fastify';
import { changePasswordSchema, newPassword, signInSchema } from '@shared/schemas';
import { normalizeEmail, normalizePhone } from '@shared/phone';
import { attemptLimiter } from '@server/lib/attempts';
import { deviceName } from '@server/lib/device';
import { HttpError, read } from '@server/lib/http';
import { ANY_STAFF, photoVersion, staffSessions, type SignedInStaff } from '@server/middleware/access';
import { audit } from '@server/services/audit';
import { isMailConfigured, sendPasswordResetCode } from '@server/services/mail';
import prisma from '@server/services/prisma';
import { removePhoto, savePhoto } from '@server/modules/staff/photo';

const MINUTE = 60_000;
const CODE_TTL_MS = 5 * MINUTE;

const loginFailures = attemptLimiter('login', 8, 15 * MINUTE);
/** After a new password, earlier wrong ones no longer keep the person out. */
export async function forgetLoginFailures({ email, phone }: { email: string | null; phone: string | null }) {
  for (const name of [email, phone]) if (name) await loginFailures.clearName(name);
}
const changeFailures = attemptLimiter('password-change', 8, 15 * MINUTE);
const codeFailures = attemptLimiter('reset-code', 5, CODE_TTL_MS);
const codeRequests = attemptLimiter('reset-request', 3, 15 * MINUTE);

// Compared against when the account doesn't exist, so the answer takes as long as for a wrong password.
const NO_ACCOUNT_HASH = bcrypt.hashSync(crypto.randomUUID(), 10);

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const publicStaff = ({ id, name, email, phone, role, mustChangePassword, photo }: SignedInStaff) => ({ id, name, email, phone, role, mustChangePassword, photo });

const open = { config: { access: 'public' } } as const;
const signedIn = { config: { access: ANY_STAFF, beforePasswordChange: true } } as const;

export default async function authRoutes(app: FastifyInstance) {
  app.post('/login', open, async (req, res) => {
    const { identifier, password } = read(signInSchema, req.body);
    const isEmail = identifier.includes('@');
    const login = isEmail ? normalizeEmail(identifier) : normalizePhone(identifier);
    const key = `${req.ip}|${login ?? identifier}`;
    if (await loginFailures.blocked(key)) throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes, or reset your password.');

    const staff = login ? await prisma.staff.findUnique({ where: isEmail ? { email: login } : { phone: login }, include: { photo: { select: { updatedAt: true } } } }) : null;
    const matches = await bcrypt.compare(password, staff?.password ?? NO_ACCOUNT_HASH);
    if (!staff || !matches) {
      await loginFailures.fail(key);
      throw new HttpError(401, 'That email, phone or password is not right');
    }
    if (!staff.active) throw new HttpError(403, 'This account is turned off. Ask the farm owner to turn it back on.');

    await loginFailures.clear(key);
    await staffSessions.start(req, res, staff.id);
    await audit(prisma, req, { action: 'Signed in', by: { staffId: staff.id, name: staff.name } });
    return { user: publicStaff({ ...staff, photo: photoVersion(staff.photo) }) };
  });

  app.get('/session', signedIn, async (req) => ({ user: publicStaff(req.staff) }));

  /**
   * The signed-in person's own account: since when, and every sign-in still open, newest use first. A session's id is the
   * hash of its cookie, which can't be turned back into the cookie, and only ever acts on this person's own sessions.
   */
  app.get('/account', signedIn, async (req) => {
    const here = staffSessions.idOf(req);
    const [staff, sessions] = await Promise.all([
      prisma.staff.findUniqueOrThrow({ where: { id: req.staff.id }, select: { createdAt: true } }),
      prisma.staffSession.findMany({ where: { staffId: req.staff.id, expiresAt: { gt: new Date() } }, orderBy: { lastUsedAt: 'desc' }, select: { id: true, userAgent: true, createdAt: true, lastUsedAt: true } }),
    ]);
    return {
      since: staff.createdAt,
      devices: sessions.map((s) => ({ id: s.id, name: deviceName(s.userAgent), signedInAt: s.createdAt, lastUsedAt: s.lastUsedAt, current: s.id === here })),
    };
  });

  /** Signs out one of your own devices. The one you are using is signed out with Sign out instead. */
  app.delete<{ Params: { id: string } }>('/sessions/:id', signedIn, async (req) => {
    const { id } = req.params;
    if (id === staffSessions.idOf(req)) throw new HttpError(409, 'This is the device you are using. Use Sign out instead.');
    await prisma.$transaction(async (tx) => {
      const session = await tx.staffSession.findFirst({ where: { id, staffId: req.staff.id }, select: { userAgent: true } });
      if (!session) throw new HttpError(404, 'That device is already signed out');
      await tx.staffSession.delete({ where: { id } });
      await audit(tx, req, { action: 'Signed out a device', description: deviceName(session.userAgent), entity: 'staff', entityId: req.staff.id });
    });
    staffSessions.forget();
    return { message: 'Signed out' };
  });

  /** Ends every sign-in of this person except the one asking, e.g. after losing a phone. */
  app.post('/sign-out-others', signedIn, async (req) => {
    const here = staffSessions.idOf(req);
    const { id } = req.staff;
    const ended = await prisma.$transaction(async (tx) => {
      const { count } = await tx.staffSession.deleteMany({ where: { staffId: id, ...(here && { id: { not: here } }) } });
      await audit(tx, req, { action: 'Signed out other devices', description: `${count} ended`, entity: 'staff', entityId: id });
      return count;
    });
    staffSessions.forget();
    return { ended };
  });

  app.put('/photo', signedIn, async (req) => savePhoto(req, req.staff.id));
  app.delete('/photo', signedIn, async (req) => removePhoto(req, req.staff.id));

  // Public, so signing out also works when the session has already ended.
  app.post('/logout', open, async (req, res) => {
    await staffSessions.end(req, res);
    return { message: 'Signed out' };
  });

  app.post('/password', signedIn, async (req, res) => {
    const { current, next } = read(changePasswordSchema, req.body);
    const { id } = req.staff;
    if (await changeFailures.blocked(id)) throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes.');
    const staff = await prisma.staff.findUniqueOrThrow({ where: { id } });
    if (!(await bcrypt.compare(current, staff.password))) {
      await changeFailures.fail(id);
      throw new HttpError(422, 'Your current password is not right', 'current');
    }
    if (current === next) throw new HttpError(422, 'Choose a password you are not using now', 'next');
    const password = await bcrypt.hash(next, 10);
    await prisma.$transaction(async (tx) => {
      await tx.staff.update({ where: { id }, data: { password, mustChangePassword: false } });
      await tx.staffSession.deleteMany({ where: { staffId: id } }); // every other phone has to sign in again
      await audit(tx, req, { action: 'Changed own password', entity: 'staff', entityId: id });
    });
    staffSessions.forget();
    await staffSessions.start(req, res, id);
    return { user: publicStaff({ ...req.staff, mustChangePassword: false }) };
  });

  // ── Forgotten password: request a code by email, check it, then set the new password ──

  app.post<{ Body: Record<string, unknown> | null }>('/forgot-password/request', open, async (req) => {
    const email = normalizeEmail(text(req.body?.email));
    if (!email.includes('@')) throw new HttpError(422, 'Enter your email address');
    if (!isMailConfigured()) throw new HttpError(503, 'Email is not set up on the server yet. Ask the farm owner to reset your password.');
    if (await codeRequests.blocked(email)) throw new HttpError(429, 'Too many codes requested. Try again in 15 minutes.');
    await codeRequests.fail(email);

    const staff = await prisma.staff.findUnique({ where: { email } });
    if (staff?.active) {
      const code = String(crypto.randomInt(100_000, 1_000_000));
      await prisma.passwordReset.deleteMany({ where: { staffId: staff.id } });
      await prisma.passwordReset.create({
        data: { staffId: staff.id, codeHash: await bcrypt.hash(code, 10), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
      });
      // Not awaited: the reply must not show, by taking longer, that the account exists.
      sendPasswordResetCode(email, code).catch((err) => req.log.error(err, 'Could not send reset code'));
    }
    return { message: 'If an account uses this email, a 6-digit code is on its way.' };
  });

  /** The matching unused code. Wrong guesses are limited per email. */
  async function findReset(email: string, code: string) {
    if (!(await codeFailures.blocked(email))) {
      const reset = await prisma.passwordReset.findFirst({
        where: { staff: { email, active: true }, usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        include: { staff: true },
      });
      if (reset && (await bcrypt.compare(code, reset.codeHash))) return reset;
      await codeFailures.fail(email);
    }
    throw new HttpError(422, 'That code is wrong or has expired. Send a new one.');
  }

  app.post<{ Body: Record<string, unknown> | null }>('/forgot-password/verify', open, async (req) => {
    await findReset(normalizeEmail(text(req.body?.email)), text(req.body?.code).trim());
    return { message: 'Code verified' };
  });

  app.post<{ Body: Record<string, unknown> | null }>('/forgot-password/reset', open, async (req) => {
    const next = read(newPassword, req.body?.newPassword);
    const { id, staff } = await findReset(normalizeEmail(text(req.body?.email)), text(req.body?.code).trim());
    const password = await bcrypt.hash(next, 10);
    await prisma.$transaction(async (tx) => {
      await tx.staff.update({ where: { id: staff.id }, data: { password, mustChangePassword: false } });
      await tx.passwordReset.update({ where: { id }, data: { usedAt: new Date() } });
      await tx.staffSession.deleteMany({ where: { staffId: staff.id } });
      await audit(tx, req, { action: 'Reset password by email', entity: 'staff', entityId: staff.id, by: { staffId: staff.id, name: staff.name } });
    });
    staffSessions.forget();
    await forgetLoginFailures(staff);
    return { message: 'Password changed' };
  });
}
