import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { eggValue, formatEggs } from '@shared/eggs';
import { payOrderSchema, reasonSchema, saleSchema, voidSaleSchema } from '@shared/schemas';
import { holdsEggs, invoiceNo, orderRef, shownStatus } from '@shared/sales';
import { addDays, dayStart, farmDay } from '@shared/time';
import { HttpError, read } from '@server/lib/http';
import { range } from '@server/lib/range';
import { ANY_STAFF, OWNER, OWNER_MANAGER } from '@server/middleware/access';
import { heldEggs, stockBefore } from '@server/modules/eggs/ledger';
import { lockCash } from '@server/modules/money/cash';
import { priceAt } from '@server/modules/settings/prices';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { findSale, handOver, needFree, ownerMay, promised, SALE_DETAILS, saleView, sellingTurn, takePayment } from './sales';

type ById = { Params: { id: string } };
const managers = { config: { access: OWNER_MANAGER } } as const;
const kes = (n: number) => `KES ${n.toLocaleString('en-KE')}`;

/** Selling and money: owner and manager only. */
export async function saleRoutes(app: FastifyInstance) {
  /** What the Sell page needs. */
  app.get('/counter', managers, async () => {
    const today = farmDay();
    const [price, stock, held, orders, customers, latest] = await Promise.all([
      priceAt(), stockBefore(prisma), heldEggs(prisma), promised(),
      prisma.customer.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, phone: true, type: true } }),
      prisma.sale.findMany({ where: { paidAt: { gte: dayStart(today) } }, include: SALE_DETAILS, orderBy: { paidAt: 'desc' }, take: 8 }),
    ]);
    return {
      price: price && { perCrate: price.perCrate, perLooseEgg: price.perLooseEgg },
      stock, held, paidWaiting: orders.paid, reserved: orders.held, free: stock - orders.paid - orders.held,
      customers, latest: latest.map(saleView),
    };
  });

  app.get<{ Querystring: { from?: string; to?: string; find?: string } }>('/', managers, async (req) => {
    const today = farmDay();
    const { from, to } = range(req.query, addDays(today, -29), today);
    const find = req.query.find?.trim();
    const number = find && /^(?:NAT-)?0*(\d{1,8})$/i.exec(find)?.[1];
    // Searching looks through everything; browsing keeps to the days chosen.
    const where: Prisma.SaleWhereInput = find
      ? { OR: [
          { customerName: { contains: find, mode: 'insensitive' } }, { customerPhone: { contains: find } },
          { payments: { some: { code: { contains: find, mode: 'insensitive' } } } }, ...(number ? [{ number: Number(number) }] : []),
        ] }
      : { paidAt: { gte: dayStart(from), lt: dayStart(addDays(to, 1)) } };
    const [sales, toCheck] = await Promise.all([
      prisma.sale.findMany({ where: { AND: [where, { paidAt: { not: null } }] }, include: SALE_DETAILS, orderBy: { paidAt: 'desc' }, take: 500 }),
      prisma.payment.findMany({ where: { method: 'mpesa', verifiedAt: null, refundedAt: null }, include: { sale: { select: { id: true, number: true, customerName: true } } }, orderBy: { receivedAt: 'asc' }, take: 200 }),
    ]);
    return {
      from, to, sales: sales.map(saleView),
      toCheck: toCheck.map((p) => ({ id: p.id, saleId: p.saleId, number: p.sale.number, customerName: p.sale.customerName, amount: p.amount, code: p.code, receivedAt: p.receivedAt })),
    };
  });

  app.get<ById>('/:id', managers, async (req) => {
    const [sale, business] = await Promise.all([
      prisma.sale.findUnique({ where: { id: req.params.id }, include: SALE_DETAILS }),
      prisma.businessDetails.findUniqueOrThrow({ where: { id: 1 } }),
    ]);
    if (!sale) throw new HttpError(404, 'That sale was not found');
    return { sale: saleView(sale), business: { name: business.name, phone: business.phone, location: business.location, kraPin: business.kraPin } };
  });

  /** A sale at the counter: paid in full, and usually taken away at once. */
  app.post('/', managers, async (req, res) => {
    const input = read(saleSchema, req.body);
    const { id, eggs, discount, discountReason, happenedAt, override } = input;
    const allowed = ownerMay(req, override);
    const repeated = await sellingTurn(async (tx) => {
      const sent = await tx.sale.findUnique({ where: { id }, include: { payments: true } });
      if (sent) {
        const paid = sent.payments.reduce((n, p) => n + p.amount, 0);
        const same = sent.enteredById === req.staff.id && sent.eggs === eggs && sent.discount === discount && +sent.happenedAt === +happenedAt && paid === input.payments.reduce((n, p) => n + p.amount, 0);
        if (!same) throw new HttpError(409, 'Your first try was already saved with different details. Check the sales list before entering it again.');
        return true;
      }
      const [price, customer] = await Promise.all([priceAt(happenedAt, tx), input.customerId ? tx.customer.findUnique({ where: { id: input.customerId } }) : null]);
      if (!price) throw new HttpError(409, 'No egg price was set at that time. The owner sets it in Settings.');
      if (input.customerId && !customer) throw new HttpError(422, 'That customer was not found', 'customerId');
      const total = eggValue(eggs, price) - discount;
      if (total < 1) throw new HttpError(422, 'The discount is the whole price. Record eggs given free on the Eggs collection page.', 'discount');

      await needFree(tx, eggs, allowed);
      const sale = await tx.sale.create({
        data: {
          id, channel: 'counter', status: 'awaiting_payment', customerId: customer?.id, customerName: customer?.name ?? input.customerName ?? 'Walk-in customer', customerPhone: customer ? customer.phone : input.customerPhone,
          eggs, perCrate: price.perCrate, perLooseEgg: price.perLooseEgg, discount, discountReason: discount ? discountReason : null, total,
          note: input.note, overrideReason: override, happenedAt, enteredById: req.staff.id,
        },
      });
      await takePayment(tx, sale, input.payments, happenedAt, req.staff.id);
      if (input.handOver) await handOver(tx, { ...sale, status: 'paid' }, happenedAt, req.staff.id, override);
      const { number } = await tx.sale.findUniqueOrThrow({ where: { id } });
      await audit(tx, req, {
        action: 'Sold eggs', description: `${invoiceNo(number)}: ${formatEggs(eggs)} to ${sale.customerName} for ${kes(total)}${discount ? `, ${kes(discount)} off: ${discountReason}` : ''}${override ? `. More than was free: ${override}` : ''}`,
        entity: 'sales', entityId: id, after: { ...input, total },
      });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id });
  });

  /**
   * Undoes a paid sale: the money goes back the way it came, today. Nothing is erased, so finished days keep their figures.
   * Eggs that came back are added to the store now.
   */
  app.post<ById>('/:id/void', { config: { access: OWNER } }, async (req) => {
    const { reason, eggsBack } = read(voidSaleSchema, req.body);
    const { id } = req.params;
    await sellingTurn(async (tx) => {
      const sale = await findSale(tx, id);
      if (sale.status === 'voided') throw new HttpError(409, 'This sale was already cancelled');
      if (!sale.paidAt) throw new HttpError(409, 'This order was never paid. Cancel the order instead.');
      await lockCash(tx);
      const now = new Date();
      if (sale.status === 'collected' && eggsBack) {
        await tx.eggMovement.create({ data: { id: crypto.randomUUID(), type: 'returned', eggs: sale.eggs, saleId: id, reason, happenedAt: now, enteredById: req.staff.id } });
      }
      await tx.payment.updateMany({ where: { saleId: id, refundedAt: null }, data: { refundedAt: now, liveCode: null } });
      await tx.sale.update({ where: { id }, data: { status: 'voided', endedAt: now, endReason: reason, endedById: req.staff.id } });
      await audit(tx, req, { action: 'Cancelled a sale', description: `${invoiceNo(sale.number)}, ${kes(sale.total)} given back${sale.collectedAt ? `, eggs ${eggsBack ? 'came back' : 'did not come back'}` : ''}: ${reason}`, entity: 'sales', entityId: id, before: sale });
    });
    return { id };
  });

  /** The owner found the M-Pesa code on the Till's own statement. */
  app.post<ById>('/payments/:id/verify', { config: { access: OWNER } }, async (req) => {
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({ where: { id, method: 'mpesa', verifiedAt: null, refundedAt: null }, data: { verifiedAt: new Date(), verifiedById: req.staff.id } });
      if (!count) throw new HttpError(409, 'This payment is already checked, or was given back');
      const payment = await tx.payment.findUniqueOrThrow({ where: { id } });
      await audit(tx, req, { action: 'Checked an M-Pesa payment', description: `${payment.code}, ${kes(payment.amount)}`, entity: 'payments', entityId: id });
    });
    return { id };
  });
}

/** Orders that are not finished. Workers hand over what is paid for, and see no money. */
export async function orderRoutes(app: FastifyInstance) {
  app.get('/', { config: { access: ANY_STAFF } }, async (req) => {
    const now = new Date();
    const [open, done] = await Promise.all([
      prisma.sale.findMany({ where: { status: { in: ['awaiting_payment', 'paid', 'ready'] } }, include: SALE_DETAILS, orderBy: { enteredAt: 'asc' } }),
      prisma.sale.findMany({ where: { collectedAt: { gte: dayStart(farmDay()) }, status: 'collected' }, include: SALE_DETAILS, orderBy: { collectedAt: 'desc' }, take: 20 }),
    ]);
    const forWorker = (s: (typeof open)[number]) => ({
      id: s.id, number: s.number, channel: s.channel, status: shownStatus(s, now), payBy: s.payBy, customerName: s.customerName, eggs: s.eggs, note: s.note, demo: s.demo,
      enteredAt: s.enteredAt, paidAt: s.paidAt, readyAt: s.readyAt, collectedAt: s.collectedAt, handedOverBy: s.handedOverBy?.name ?? null,
    });
    const worker = req.staff.role === 'worker';
    // An order nobody paid for is over once its time has run out.
    const live = open.filter((s) => s.status !== 'awaiting_payment' || (!worker && holdsEggs(s, now)));
    return worker ? { orders: live.map(forWorker), done: done.map(forWorker) } : { orders: live.map(saleView), done: done.map(saleView) };
  });

  app.post<ById>('/:id/ready', { config: { access: ANY_STAFF } }, async (req) => {
    const { id } = req.params;
    await sellingTurn(async (tx) => {
      const sale = await findSale(tx, id);
      if (sale.status !== 'paid') throw new HttpError(409, sale.status === 'awaiting_payment' ? 'This order is not paid yet' : 'This order has already moved on');
      await tx.sale.update({ where: { id }, data: { status: 'ready', readyAt: new Date() } });
      await audit(tx, req, { action: 'Packed an order', description: `${invoiceNo(sale.number)}: ${formatEggs(sale.eggs)}`, entity: 'sales', entityId: id });
    });
    return { id };
  });

  app.post<ById>('/:id/hand-over', { config: { access: ANY_STAFF } }, async (req) => {
    const { id } = req.params;
    await sellingTurn(async (tx) => {
      const sale = await findSale(tx, id);
      await handOver(tx, sale, new Date(), req.staff.id, sale.overrideReason);
      await audit(tx, req, { action: 'Handed over an order', description: `${invoiceNo(sale.number)}: ${formatEggs(sale.eggs)} to ${sale.customerName}`, entity: 'sales', entityId: id });
    });
    return { id };
  });

  /** Money received for an order made online: the customer's code found on the Till, or paid at the farm. */
  app.post<ById>('/:id/pay', managers, async (req) => {
    const { payments, override } = read(payOrderSchema, req.body);
    const allowed = ownerMay(req, override);
    const { id } = req.params;
    await sellingTurn(async (tx) => {
      const sale = await findSale(tx, id);
      if (sale.status !== 'awaiting_payment') throw new HttpError(409, sale.paidAt ? 'This order is already paid' : 'This order was cancelled');
      // Its own reservation is left out of the sum, so an order still held always fits.
      await needFree(tx, sale.eggs, allowed, id);
      await takePayment(tx, sale, payments, new Date(), req.staff.id);
      if (override) await tx.sale.update({ where: { id }, data: { overrideReason: override } });
      await audit(tx, req, { action: 'Received payment for an order', description: `${sale.customerName}, ${kes(sale.total)}${override ? `. More than was free: ${override}` : ''}`, entity: 'sales', entityId: id, after: { payments } });
    });
    return { id };
  });

  /** For an unpaid order: the code isn't on the Till, or the customer changed their mind. */
  app.post<ById>('/:id/cancel', managers, async (req) => {
    const { reason } = read(reasonSchema, req.body);
    const { id } = req.params;
    await sellingTurn(async (tx) => {
      const sale = await findSale(tx, id);
      if (sale.status !== 'awaiting_payment') throw new HttpError(409, sale.paidAt ? 'This order is paid. The owner can cancel the sale and give the money back.' : 'This order was already cancelled');
      await tx.sale.update({ where: { id }, data: { status: 'cancelled', endedAt: new Date(), endReason: reason, endedById: req.staff.id } });
      await audit(tx, req, { action: 'Cancelled an unpaid order', description: `${orderRef(id)}, ${sale.customerName}${sale.claimedCode ? `, code ${sale.claimedCode}` : ''}: ${reason}`, entity: 'sales', entityId: id, before: sale });
    });
    return { id };
  });
}
