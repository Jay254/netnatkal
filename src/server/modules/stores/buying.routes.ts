import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { payBillSchema, purchaseSchema, reasonSchema, receiveSchema, supplierSchema } from '@shared/schemas';
import { orderNo } from '@shared/sales';
import { HttpError, read } from '@server/lib/http';
import { OWNER_MANAGER } from '@server/middleware/access';
import { lockCash } from '@server/modules/money/cash';
import { nextPurchaseNumber } from '@server/modules/sales/sales';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { changeItem, lockStores } from './stores.routes';

type ById = { Params: { id: string } };
const managers = { config: { access: OWNER_MANAGER } } as const;
const kes = (n: number) => `KES ${n.toLocaleString('en-KE')}`;
const DETAILS = {
  supplier: { select: { id: true, name: true, phone: true } }, enteredBy: { select: { name: true } },
  lines: { include: { item: { select: { name: true, unit: true, kind: true } } }, orderBy: { id: 'asc' } },
  expenses: { where: { voidedAt: null }, select: { happenedAt: true, paidFrom: true } },
} satisfies Prisma.PurchaseInclude;

const view = (p: Prisma.PurchaseGetPayload<{ include: typeof DETAILS }>) => ({
  id: p.id, number: p.number, supplier: p.supplier, status: p.status, total: p.total, billNumber: p.billNumber, note: p.note, demo: p.demo,
  createdAt: p.createdAt, receivedAt: p.receivedAt, endReason: p.endReason, enteredBy: p.enteredBy?.name ?? 'Demo data',
  lines: p.lines.map((l) => ({ itemId: l.itemId, name: l.item.name, unit: l.item.unit, quantity: l.quantity, received: l.received, cost: l.cost })),
  paid: p.expenses[0] ? { at: p.expenses[0].happenedAt, from: p.expenses[0].paidFrom } : null,
});

export async function supplierRoutes(app: FastifyInstance) {
  app.get('/', managers, async () => {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { name: 'asc' },
      include: { purchases: { where: { status: { not: 'cancelled' } }, include: { expenses: { where: { voidedAt: null }, select: { id: true } } } }, expenses: { where: { voidedAt: null }, select: { amount: true } } },
    });
    return {
      suppliers: suppliers.map(({ purchases, expenses, ...s }) => ({
        id: s.id, name: s.name, phone: s.phone, supplies: s.supplies, note: s.note, active: s.active, demo: s.demo, orders: purchases.length,
        paid: expenses.reduce((n, e) => n + e.amount, 0),
        owed: purchases.reduce((n, p) => n + (p.status === 'received' && !p.expenses.length ? p.total : 0), 0),
      })),
    };
  });
  app.post('/', managers, async (req, res) => {
    const input = read(supplierSchema, req.body);
    const supplier = await prisma.$transaction(async (tx) => {
      const created = await tx.supplier.create({ data: input });
      await audit(tx, req, { action: 'Added a supplier', description: input.name, entity: 'suppliers', entityId: created.id, after: input });
      return created;
    });
    return res.status(201).send({ id: supplier.id });
  });
  app.put<ById>('/:id', managers, async (req) => {
    const input = read(supplierSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const before = await tx.supplier.findUnique({ where: { id } });
      if (!before) throw new HttpError(404, 'That supplier was not found');
      await tx.supplier.update({ where: { id }, data: input });
      await audit(tx, req, { action: 'Changed a supplier', description: input.name, entity: 'suppliers', entityId: id, before, after: input });
    });
    return { id };
  });
}

export async function purchaseRoutes(app: FastifyInstance) {
  app.get('/', managers, async () => {
    const purchases = await prisma.purchase.findMany({ include: DETAILS, orderBy: { createdAt: 'desc' }, take: 300 });
    return { purchases: purchases.map(view) };
  });

  app.post('/', managers, async (req, res) => {
    const { id, supplierId, note, lines } = read(purchaseSchema, req.body);
    const total = lines.reduce((n, l) => n + l.cost, 0);
    const repeated = await prisma.$transaction(async (tx) => {
      await lockStores(tx);
      const sent = await tx.purchase.findUnique({ where: { id } });
      if (sent) {
        if (sent.supplierId !== supplierId || sent.total !== total) throw new HttpError(409, 'Your first try was already saved with different details. Check the list before entering it again.');
        return true;
      }
      const [supplier, items] = await Promise.all([tx.supplier.findUnique({ where: { id: supplierId } }), tx.item.count({ where: { id: { in: lines.map((l) => l.itemId) }, active: true } })]);
      if (!supplier?.active) throw new HttpError(422, 'That supplier was not found', 'supplierId');
      if (items !== lines.length) throw new HttpError(422, 'Something on the list was not found in the stores', 'lines');
      const number = await nextPurchaseNumber(tx);
      await tx.purchase.create({ data: { id, number, supplierId, note, total, enteredById: req.staff.id, lines: { create: lines } } });
      await audit(tx, req, { action: 'Ordered supplies', description: `${orderNo(number)} from ${supplier.name}, ${kes(total)}`, entity: 'purchases', entityId: id, after: { lines, note } });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id });
  });

  /** The goods came: what really arrived goes into the stores, and the bill is what the supplier asked for. */
  app.post<ById>('/:id/receive', managers, async (req) => {
    const { billNumber, total, lines } = read(receiveSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockStores(tx);
      const purchase = await tx.purchase.findUnique({ where: { id }, include: { lines: true, supplier: true } });
      if (!purchase) throw new HttpError(404, 'That order was not found');
      if (purchase.status !== 'ordered') throw new HttpError(409, purchase.status === 'received' ? 'These goods were already received' : 'This order was cancelled');
      const came = new Map(lines.map((l) => [l.itemId, l.received]));
      if (purchase.lines.some((l) => !came.has(l.itemId)) || came.size !== purchase.lines.length) throw new HttpError(422, 'Say how much came of everything on the order', 'lines');
      if (![...came.values()].some((n) => n > 0)) throw new HttpError(422, 'Nothing came. Cancel the order instead.', 'lines');
      const now = new Date();
      for (const line of purchase.lines) {
        const received = came.get(line.itemId)!;
        await tx.purchaseLine.update({ where: { id: line.id }, data: { received } });
        if (received) {
          await changeItem(tx, line.itemId, () => tx.itemMovement.create({ data: { id: crypto.randomUUID(), itemId: line.itemId, type: 'received', quantity: received, purchaseId: id, happenedAt: now, enteredById: req.staff.id } }));
        }
      }
      await tx.purchase.update({ where: { id }, data: { status: 'received', receivedAt: now, billNumber, total } });
      await audit(tx, req, { action: 'Received an order', description: `${orderNo(purchase.number)} from ${purchase.supplier.name}, bill ${kes(total)}`, entity: 'purchases', entityId: id, before: { total: purchase.total }, after: { total, billNumber, lines } });
    });
    return { id };
  });

  /** Pays the whole bill. The expense carries the order, and one bill can only have one that stands. */
  app.post<ById>('/:id/pay', managers, async (req, res) => {
    const { id: expenseId, happenedAt, paidFrom } = read(payBillSchema, req.body);
    const { id } = req.params;
    const repeated = await prisma.$transaction(async (tx) => {
      await lockCash(tx);
      const purchase = await tx.purchase.findUnique({ where: { id }, include: { supplier: true, expenses: { where: { voidedAt: null } }, lines: { include: { item: true } } } });
      if (!purchase) throw new HttpError(404, 'That order was not found');
      if (purchase.expenses.some((e) => e.id === expenseId)) return true;
      if (purchase.expenses.length) throw new HttpError(409, 'This bill is already paid');
      if (purchase.status !== 'received') throw new HttpError(409, 'Record what came first, then pay the bill');
      if (purchase.total < 1) throw new HttpError(409, 'There is nothing to pay on this bill');
      const kinds = new Set(purchase.lines.map((l) => l.item.kind));
      const category = kinds.size > 1 ? 'Other' : { feed: 'Feed', medicine: 'Medicine and vet', packaging: 'Packaging', other: 'Other' }[[...kinds][0]];
      const what = `Bill for ${orderNo(purchase.number)}${purchase.billNumber ? ` (${purchase.billNumber})` : ''}, ${purchase.supplier.name}`;
      await tx.expense.create({ data: { id: expenseId, amount: purchase.total, category, what, paidFrom, supplierId: purchase.supplierId, purchaseId: id, happenedAt, enteredById: req.staff.id } });
      await audit(tx, req, { action: 'Paid a supplier', description: `${what}: ${kes(purchase.total)}`, entity: 'expenses', entityId: expenseId });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id });
  });

  app.post<ById>('/:id/cancel', managers, async (req) => {
    const { reason } = read(reasonSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockStores(tx);
      const purchase = await tx.purchase.findUnique({ where: { id } });
      if (!purchase) throw new HttpError(404, 'That order was not found');
      if (purchase.status !== 'ordered') throw new HttpError(409, 'Only an order that hasn\'t arrived can be cancelled');
      await tx.purchase.update({ where: { id }, data: { status: 'cancelled', endReason: reason } });
      await audit(tx, req, { action: 'Cancelled an order to a supplier', description: `${orderNo(purchase.number)}: ${reason}`, entity: 'purchases', entityId: id });
    });
    return { id };
  });
}
