import crypto from 'crypto';
import bcrypt from 'bcrypt';
import type { FastifyInstance } from 'fastify';
import { changePinSchema, customerDetailsSchema, customerSignInSchema, signUpSchema } from '@shared/schemas';
import { attemptLimiter } from '@server/lib/attempts';
import { HttpError, isTaken, read } from '@server/lib/http';
import { customerSessions, type SignedInCustomer } from '@server/middleware/access';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { priceAt } from '@server/modules/settings/prices';

const MINUTE = 60_000;
// A 6-digit PIN needs a limit per phone number as well: many addresses guessing at one account.
const failuresHere = attemptLimiter(5, 15 * MINUTE);
const failuresPerPhone = attemptLimiter(20, 60 * MINUTE);
const signUps = attemptLimiter(10, 60 * MINUTE);

const NO_ACCOUNT_HASH = bcrypt.hashSync(crypto.randomUUID(), 10);
const publicCustomer = ({ name, phone }: Pick<SignedInCustomer, 'name' | 'phone'>) => ({ name, phone });

const open = { config: { access: 'public' } } as const;
const customers = { config: { access: 'customer' } } as const;

/** Everything a buyer can reach. Nothing here may return farm data: flock, health, exact stock, totals, staff or other customers. */
export default async function shopRoutes(app: FastifyInstance) {
  app.get('/offer', open, async () => {
    const [price, business] = await Promise.all([priceAt(), prisma.businessDetails.findUniqueOrThrow({ where: { id: 1 } })]);
    return { pricePerCrate: price?.perCrate ?? null, business: { name: business.name, phone: business.phone, location: business.location } };
  });

  /** Always makes a new customer. It never attaches older purchases to a phone number nobody has proven is theirs. */
  app.post('/auth/signup', open, async (req, res) => {
    const { name, phone, pin } = read(signUpSchema, req.body);
    if (signUps.blocked(req.ip)) throw new HttpError(429, 'Too many new accounts from here. Try again in an hour.');
    const pinHash = await bcrypt.hash(pin, 10);
    const account = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({ data: { name, phone } });
      const created = await tx.customerAccount.create({ data: { customerId: customer.id, phone, pinHash, privacyAcceptedAt: new Date() } });
      await audit(tx, req, { action: 'Signed up', entity: 'customers', entityId: customer.id, by: { customerId: customer.id, name } });
      return created;
    }).catch((err) => {
      if (isTaken(err, 'phone')) throw new HttpError(409, 'This number already has an account. Sign in, or call the farm if you forgot your PIN.', 'phone');
      throw err;
    });
    signUps.fail(req.ip);
    await customerSessions.start(req, res, account.id);
    return res.status(201).send({ user: publicCustomer({ name, phone }) });
  });

  app.post('/auth/login', open, async (req, res) => {
    const { phone, pin } = read(customerSignInSchema, req.body);
    const key = `${req.ip}|${phone}`;
    if (failuresHere.blocked(key) || failuresPerPhone.blocked(phone)) throw new HttpError(429, 'Too many wrong PINs. Try again later, or call the farm.');
    const account = await prisma.customerAccount.findUnique({ where: { phone }, include: { customer: true } });
    const matches = await bcrypt.compare(pin, account?.pinHash ?? NO_ACCOUNT_HASH);
    if (!account || !matches) {
      failuresHere.fail(key);
      failuresPerPhone.fail(phone);
      throw new HttpError(401, 'That phone number or PIN is not right');
    }
    if (!account.active) throw new HttpError(403, 'This account is turned off. Please call the farm.');
    failuresHere.clear(key);
    failuresPerPhone.clear(phone);
    await customerSessions.start(req, res, account.id);
    return { user: publicCustomer({ name: account.customer.name, phone }) };
  });

  app.post('/auth/logout', open, async (req, res) => {
    await customerSessions.end(req, res);
    return { message: 'Signed out' };
  });

  app.get('/auth/session', customers, async (req) => ({ user: publicCustomer(req.customer) }));

  app.put('/me', customers, async (req) => {
    const { name } = read(customerDetailsSchema, req.body);
    const { customerId, phone } = req.customer;
    await prisma.$transaction(async (tx) => {
      await tx.customer.update({ where: { id: customerId }, data: { name } });
      await audit(tx, req, { action: 'Changed own name', entity: 'customers', entityId: customerId, before: { name: req.customer.name }, after: { name } });
    });
    customerSessions.forget();
    return { user: publicCustomer({ name, phone }) };
  });

  app.post('/me/pin', customers, async (req, res) => {
    const { current, next } = read(changePinSchema, req.body);
    const { accountId, customerId, phone } = req.customer;
    if (failuresPerPhone.blocked(phone)) throw new HttpError(429, 'Too many wrong PINs. Try again later.');
    const account = await prisma.customerAccount.findUniqueOrThrow({ where: { id: accountId } });
    if (!(await bcrypt.compare(current, account.pinHash))) {
      failuresPerPhone.fail(phone);
      throw new HttpError(422, 'Your current PIN is not right', 'current');
    }
    const pinHash = await bcrypt.hash(next, 10);
    await prisma.$transaction(async (tx) => {
      await tx.customerAccount.update({ where: { id: accountId }, data: { pinHash } });
      await tx.customerSession.deleteMany({ where: { accountId } });
      await audit(tx, req, { action: 'Changed own PIN', entity: 'customers', entityId: customerId });
    });
    customerSessions.forget();
    await customerSessions.start(req, res, accountId);
    return { message: 'PIN changed' };
  });
}
