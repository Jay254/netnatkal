import crypto from 'crypto';
import bcrypt from 'bcrypt';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { User } from '@prisma/client';
import { attemptLimiter } from '@server/lib/attempts';
import { MIN_PASSWORD, normalizeEmail, normalizePhone } from '@server/lib/identity';
import { ensureAuthenticated, signToken } from '@server/middleware/auth';
import { logAudit } from '@server/services/audit';
import { isMailConfigured, sendPasswordResetCode } from '@server/services/mail';
import prisma from '@server/services/prisma';

const MINUTE = 60_000;
const CODE_TTL_MS = 5 * MINUTE;

const loginFailures = attemptLimiter(8, 15 * MINUTE);
const codeFailures = attemptLimiter(5, CODE_TTL_MS);
const codeRequests = attemptLimiter(3, 15 * MINUTE);

// Compared against when the account doesn't exist, so the answer takes as long as for a wrong password.
const NO_ACCOUNT_HASH = bcrypt.hashSync(crypto.randomUUID(), 10);

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const publicUser = ({ id, name, email, role }: User) => ({ id, name, email, role });
const reject = (res: FastifyReply, status: number, message: string) => res.status(status).send({ message });

export default async function authRoutes(app: FastifyInstance) {
  app.post<{ Body: Record<string, unknown> }>('/login', async (req, res) => {
    const identifier = text(req.body?.identifier).trim();
    const password = text(req.body?.password);
    if (!identifier || !password) return reject(res, 422, 'Enter your email or phone, and your password');

    const isEmail = identifier.includes('@');
    const login = isEmail ? normalizeEmail(identifier) : normalizePhone(identifier);
    const key = `${req.ip}|${login ?? identifier}`;
    if (loginFailures.blocked(key)) return reject(res, 429, 'Too many wrong passwords. Try again in 15 minutes, or reset your password.');

    const user = login ? await prisma.user.findUnique({ where: isEmail ? { email: login } : { phone: login } }) : null;
    const matches = await bcrypt.compare(password, user?.password ?? NO_ACCOUNT_HASH);
    if (!user || !matches) {
      loginFailures.fail(key);
      return reject(res, 401, 'That email, phone or password is not right');
    }
    if (!user.active) return reject(res, 403, 'This account is turned off. Ask the farm owner to turn it back on.');

    loginFailures.clear(key);
    await logAudit({ userId: user.id, userName: user.name, action: 'Signed in', ipAddress: req.ip });
    return { token: signToken({ id: user.id, name: user.name, role: user.role }), user: publicUser(user) };
  });

  app.get('/session', { onRequest: ensureAuthenticated }, async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user?.active) return reject(res, 401, 'Please sign in again');
    return { user: publicUser(user) };
  });

  // ── Forgotten password: request a code by email, check it, then set the new password ──

  app.post<{ Body: Record<string, unknown> }>('/forgot-password/request', async (req, res) => {
    const email = normalizeEmail(text(req.body?.email));
    if (!email.includes('@')) return reject(res, 422, 'Enter your email address');
    if (!isMailConfigured()) return reject(res, 503, 'Email is not set up on the server yet. Ask the farm owner to reset your password.');
    if (codeRequests.blocked(email)) return reject(res, 429, 'Too many codes requested. Try again in 15 minutes.');
    codeRequests.fail(email);

    const user = await prisma.user.findUnique({ where: { email } });
    if (user?.active) {
      const code = String(crypto.randomInt(100_000, 1_000_000));
      await prisma.passwordReset.deleteMany({ where: { userId: user.id } });
      await prisma.passwordReset.create({
        data: { userId: user.id, codeHash: await bcrypt.hash(code, 10), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
      });
      // Not awaited: the reply must not show, by taking longer, that the account exists.
      sendPasswordResetCode(user.email, code).catch((err) => req.log.error(err, 'Could not send reset code'));
    }
    return { message: 'If an account uses this email, a 6-digit code is on its way.' };
  });

  /** The matching unused code, or null. Wrong guesses are limited per email. */
  async function findReset(email: string, code: string) {
    if (codeFailures.blocked(email)) return null;
    const reset = await prisma.passwordReset.findFirst({
      where: { user: { email, active: true }, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      include: { user: true },
    });
    if (reset && (await bcrypt.compare(code, reset.codeHash))) return reset;
    codeFailures.fail(email);
    return null;
  }
  const BAD_CODE = 'That code is wrong or has expired. Send a new one.';

  app.post<{ Body: Record<string, unknown> }>('/forgot-password/verify', async (req, res) => {
    const reset = await findReset(normalizeEmail(text(req.body?.email)), text(req.body?.code).trim());
    return reset ? { message: 'Code verified' } : reject(res, 422, BAD_CODE);
  });

  app.post<{ Body: Record<string, unknown> }>('/forgot-password/reset', async (req, res) => {
    const email = normalizeEmail(text(req.body?.email));
    const newPassword = text(req.body?.newPassword);
    if (newPassword.length < MIN_PASSWORD) return reject(res, 422, `Use at least ${MIN_PASSWORD} characters`);

    const reset = await findReset(email, text(req.body?.code).trim());
    if (!reset) return reject(res, 422, BAD_CODE);

    const password = await bcrypt.hash(newPassword, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: reset.userId }, data: { password } }),
      prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
    ]);
    await logAudit({ userId: reset.userId, userName: reset.user.name, action: 'Reset password', ipAddress: req.ip });
    return { message: 'Password changed' };
  });
}
