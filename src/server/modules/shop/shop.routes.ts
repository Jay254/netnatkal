import crypto from 'crypto';
import bcrypt from 'bcrypt';
import type { FastifyInstance } from 'fastify';
import { changePinSchema, claimSchema, customerDetailsSchema, customerSignInSchema, orderSchema, signUpSchema } from '@shared/schemas';
import { cashHoldUntil, HOLD_MINUTES, holdsEggs, invoiceNo, LIMITED_BELOW, orderRef, shownStatus } from '@shared/sales';
import { EGGS_PER_TRAY } from '@shared/eggs';
import { attemptLimiter } from '@server/lib/attempts';
import { HttpError, isTaken, read } from '@server/lib/http';
import { customerSessions, type SignedInCustomer } from '@server/middleware/access';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { freeEggs, sellingTurn } from '@server/modules/sales/sales';
import { priceAt } from '@server/modules/settings/prices';
import type { Payment, Sale } from '@prisma/client';

const MINUTE = 60_000;
// A 6-digit PIN needs a limit per phone number as well: many addresses guessing at one account.
const failuresHere = attemptLimiter('pin-here', 5, 15 * MINUTE);
const failuresPerPhone = attemptLimiter('pin-phone', 20, 60 * MINUTE);
/** After staff set a new PIN, earlier wrong ones no longer keep the customer out. */
export async function forgetPinFailures(phone: string) {
  await failuresHere.clearName(phone);
  await failuresPerPhone.clear(phone);
}
const signUps = attemptLimiter('sign-up', 10, 60 * MINUTE);

const NO_ACCOUNT_HASH = bcrypt.hashSync(crypto.randomUUID(), 10);
const publicCustomer = ({ name, phone }: Pick<SignedInCustomer, 'name' | 'phone'>) => ({ name, phone });

/** An order as its own customer sees it. */
const orderView = (o: Sale & { payments: Payment[] }) => ({
  id: o.id, ref: orderRef(o.id), invoice: o.number === null ? null : invoiceNo(o.number), status: shownStatus(o), payBy: o.payBy, eggs: o.eggs, perCrate: o.perCrate, perLooseEgg: o.perLooseEgg,
  discount: o.discount, total: o.total, orderedAt: o.enteredAt, reservedUntil: o.reservedUntil, claimedCode: o.claimedCode, paidAt: o.paidAt, collectedAt: o.collectedAt,
  payments: o.payments.map((p) => ({ method: p.method, amount: p.amount, code: p.code })),
});

const open = { config: { access: 'public' } } as const;
const customers = { config: { access: 'customer' } } as const;

/** Everything a buyer can reach. Nothing here may return farm data: flock, health, exact stock, totals, staff or other customers. */
export default async function shopRoutes(app: FastifyInstance) {
  app.get('/offer', open, async () => {
    const [price, business, free] = await Promise.all([priceAt(), prisma.businessDetails.findUniqueOrThrow({ where: { id: 1 } }), freeEggs()]);
    const trays = Math.floor(free / EGGS_PER_TRAY);
    // In words only: how many eggs the farm has is its own business.
    const availability = trays < 1 ? 'sold_out' : trays < LIMITED_BELOW ? 'limited' : 'available';
    // Cash at the farm is always possible; M-Pesa once the owner has saved the Till number.
    return { pricePerCrate: price?.perCrate ?? null, canOrder: Boolean(price), payBy: business.till ? ['mpesa', 'cash'] : ['cash'], availability, business: { name: business.name, phone: business.phone, location: business.location } };
  });

  /** Always makes a new customer. It never attaches older purchases to a phone number nobody has proven is theirs. */
  app.post('/auth/signup', open, async (req, res) => {
    const { name, phone, pin } = read(signUpSchema, req.body);
    if (await signUps.blocked(req.ip)) throw new HttpError(429, 'Too many new accounts from here. Try again in an hour.');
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
    await signUps.fail(req.ip);
    await customerSessions.start(req, res, account.id);
    return res.status(201).send({ user: publicCustomer({ name, phone }) });
  });

  app.post('/auth/login', open, async (req, res) => {
    const { phone, pin } = read(customerSignInSchema, req.body);
    const key = `${req.ip}|${phone}`;
    if ((await failuresHere.blocked(key)) || (await failuresPerPhone.blocked(phone))) throw new HttpError(429, 'Too many wrong PINs. Try again later, or call the farm.');
    const account = await prisma.customerAccount.findUnique({ where: { phone }, include: { customer: true } });
    const matches = await bcrypt.compare(pin, account?.pinHash ?? NO_ACCOUNT_HASH);
    if (!account || !matches) {
      await failuresHere.fail(key);
      await failuresPerPhone.fail(phone);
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

  /** Only ever the signed-in customer's own order. */
  const own = (req: { customer: SignedInCustomer }, id: string) => ({ id, customerId: req.customer.customerId });

  app.get('/orders', customers, async (req) => {
    const found = await prisma.sale.findMany({ where: { customerId: req.customer.customerId }, include: { payments: true }, orderBy: { enteredAt: 'desc' }, take: 50 });
    return { orders: found.map(orderView) };
  });

  app.get<{ Params: { id: string } }>('/orders/:id', customers, async (req) => {
    const [order, business] = await Promise.all([
      prisma.sale.findFirst({ where: own(req, req.params.id), include: { payments: true } }),
      prisma.businessDetails.findUniqueOrThrow({ where: { id: 1 } }),
    ]);
    if (!order) throw new HttpError(404, 'That order was not found');
    return { order: orderView(order), business: { name: business.name, phone: business.phone, location: business.location, till: business.till } };
  });

  /** Keeps the eggs while the customer pays: 15 minutes for M-Pesa, until the end of tomorrow for cash at the farm. One unpaid order at a time. */
  app.post('/orders', customers, async (req, res) => {
    const { id, trays, payBy } = read(orderSchema, req.body);
    const { customerId, name, phone } = req.customer;
    const repeated = await sellingTurn(async (tx) => {
      const sent = await tx.sale.findUnique({ where: { id } });
      if (sent) {
        if (sent.customerId !== customerId || sent.eggs !== trays * EGGS_PER_TRAY) throw new HttpError(409, 'This order was already sent. Look in your orders.');
        return true;
      }
      const [price, business, unpaid] = await Promise.all([priceAt(new Date(), tx), tx.businessDetails.findUniqueOrThrow({ where: { id: 1 } }), tx.sale.findMany({ where: { customerId, status: 'awaiting_payment' } })]);
      if (!price) throw new HttpError(409, 'You can\'t order here yet. Please call the farm.');
      if (payBy === 'mpesa' && !business.till) throw new HttpError(409, 'M-Pesa isn\'t ready yet. Choose cash when you collect.', 'payBy');
      if (unpaid.some((o) => holdsEggs(o))) throw new HttpError(409, 'You already have an order waiting to be paid. Pay for it or cancel it first.');
      const eggs = trays * EGGS_PER_TRAY;
      if (eggs > (await freeEggs(tx))) throw new HttpError(409, 'We don\'t have that many trays right now. Try fewer, or call the farm.', 'trays');
      const now = new Date();
      await tx.sale.create({
        data: {
          id, channel: 'online', status: 'awaiting_payment', payBy, customerId, customerName: name, customerPhone: phone, eggs, perCrate: price.perCrate, perLooseEgg: price.perLooseEgg,
          total: trays * price.perCrate, reservedUntil: payBy === 'cash' ? cashHoldUntil(now) : new Date(now.getTime() + HOLD_MINUTES * MINUTE), happenedAt: now,
        },
      });
      await audit(tx, req, { action: 'Ordered eggs', description: `${orderRef(id)}: ${trays} ${trays === 1 ? 'tray' : 'trays'}, KES ${(trays * price.perCrate).toLocaleString('en-KE')}, ${payBy === 'cash' ? 'cash when collected' : 'M-Pesa'}`, entity: 'sales', entityId: id });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id });
  });

  /** "I have paid": staff check the code before anything is released. A late one is still taken, so no payment gets lost. */
  app.post<{ Params: { id: string } }>('/orders/:id/claim', customers, async (req) => {
    const { code } = read(claimSchema, req.body);
    const { id } = req.params;
    await sellingTurn(async (tx) => {
      const order = await tx.sale.findFirst({ where: own(req, id) });
      if (!order) throw new HttpError(404, 'That order was not found');
      if (order.claimedCode === code) return;
      if (order.payBy === 'cash') throw new HttpError(409, 'This order is paid in cash when you collect it.', 'code');
      if (order.status !== 'awaiting_payment') throw new HttpError(409, order.paidAt ? 'This order is already paid' : 'This order was cancelled. If you paid, please call the farm.');
      const used = (await tx.payment.findUnique({ where: { liveCode: code } })) ?? (await tx.sale.findFirst({ where: { claimedCode: code, status: 'awaiting_payment' } }));
      if (used) throw new HttpError(409, 'That code was already used. Check it, or call the farm.', 'code');
      await tx.sale.update({ where: { id }, data: { claimedCode: code, claimedAt: new Date() } });
      await audit(tx, req, { action: 'Sent an M-Pesa code', description: `${orderRef(id)}: ${code}`, entity: 'sales', entityId: id });
    });
    return { id };
  });

  app.post<{ Params: { id: string } }>('/orders/:id/cancel', customers, async (req) => {
    const { id } = req.params;
    await sellingTurn(async (tx) => {
      const order = await tx.sale.findFirst({ where: own(req, id) });
      if (!order) throw new HttpError(404, 'That order was not found');
      if (order.status === 'cancelled') return;
      if (order.status !== 'awaiting_payment' || order.claimedCode) throw new HttpError(409, 'You have paid for this order. Please call the farm to change it.');
      await tx.sale.update({ where: { id }, data: { status: 'cancelled', endedAt: new Date(), endReason: 'Cancelled by the customer' } });
      await audit(tx, req, { action: 'Cancelled own order', description: orderRef(id), entity: 'sales', entityId: id });
    });
    return { id };
  });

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
    if (await failuresPerPhone.blocked(phone)) throw new HttpError(429, 'Too many wrong PINs. Try again later.');
    const account = await prisma.customerAccount.findUniqueOrThrow({ where: { id: accountId } });
    if (!(await bcrypt.compare(current, account.pinHash))) {
      await failuresPerPhone.fail(phone);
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
