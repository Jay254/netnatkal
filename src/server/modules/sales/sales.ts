import type { PaymentMethod, Prisma, Sale } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import { formatEggs } from '@shared/eggs';
import { holdsEggs, shownStatus } from '@shared/sales';
import { HttpError, isTaken } from '@server/lib/http';
import { changeStock, lockEggs, stockBefore } from '@server/modules/eggs/ledger';
import { lockCash } from '@server/modules/money/cash';
import prisma from '@server/services/prisma';

type Tx = Prisma.TransactionClient;
type Paid = { method: PaymentMethod; amount: number; code?: string };
const NAMES = { select: { name: true } } as const;

export const SALE_DETAILS = {
  enteredBy: NAMES, handedOverBy: NAMES, endedBy: NAMES,
  payments: { include: { verifiedBy: NAMES }, orderBy: { enteredAt: 'asc' } },
} satisfies Prisma.SaleInclude;
type Detailed = Prisma.SaleGetPayload<{ include: typeof SALE_DETAILS }>;

/** A sale for the owner and manager. */
export const saleView = (s: Detailed) => ({
  id: s.id, number: s.number, channel: s.channel, status: shownStatus(s), customerId: s.customerId, customerName: s.customerName, customerPhone: s.customerPhone,
  payBy: s.payBy, eggs: s.eggs, perCrate: s.perCrate, perLooseEgg: s.perLooseEgg, discount: s.discount, discountReason: s.discountReason, total: s.total,
  note: s.note, overrideReason: s.overrideReason, reservedUntil: s.reservedUntil, claimedCode: s.claimedCode, claimedAt: s.claimedAt, demo: s.demo,
  happenedAt: s.happenedAt, enteredAt: s.enteredAt, enteredBy: s.enteredBy?.name ?? null, paidAt: s.paidAt, readyAt: s.readyAt,
  collectedAt: s.collectedAt, handedOverBy: s.handedOverBy?.name ?? null,
  ended: s.endedAt ? { at: s.endedAt, by: s.endedBy?.name ?? null, reason: s.endReason } : null,
  payments: s.payments.map((p) => ({
    id: p.id, method: p.method, amount: p.amount, code: p.code, receivedAt: p.receivedAt, refundedAt: p.refundedAt,
    verified: p.verifiedAt ? { at: p.verifiedAt, by: p.verifiedBy?.name ?? null } : null,
  })),
});

/**
 * What orders keep back from the eggs in the store: paid for but not collected, and unpaid but still held.
 * `except`: the order being paid or handed over now.
 */
export async function promised(tx: Tx = prisma, except?: string) {
  const open = await tx.sale.findMany({
    where: { status: { in: ['awaiting_payment', 'paid', 'ready'] }, ...(except && { id: { not: except } }) },
    select: { eggs: true, status: true, reservedUntil: true, claimedCode: true },
  });
  let paid = 0;
  let held = 0;
  for (const o of open) {
    if (o.status !== 'awaiting_payment') paid += o.eggs;
    else if (holdsEggs(o)) held += o.eggs;
  }
  return { paid, held };
}

/** Eggs nobody has paid for or reserved. */
export async function freeEggs(tx: Tx = prisma, except?: string) {
  const [stock, { paid, held }] = await Promise.all([stockBefore(tx), promised(tx, except)]);
  return stock - paid - held;
}

export async function needFree(tx: Tx, eggs: number, allowed: boolean, except?: string) {
  const free = await freeEggs(tx, except);
  if (eggs > free && !allowed) {
    throw new HttpError(409, free > 0
      ? `Only ${formatEggs(free)} are free to sell. The rest are paid for or reserved, or the store needs counting.`
      : 'No eggs are free to sell. They are paid for or reserved, or the store needs counting.', 'override');
  }
}

export const ownerMay = (req: FastifyRequest, reason: string | null) => {
  if (reason && req.staff.role !== 'owner') throw new HttpError(403, 'Only the owner can sell more eggs than are free');
  return Boolean(reason);
};

async function nextNumber(tx: Tx, id: string) {
  const { next } = await tx.numberSeries.upsert({ where: { id }, update: { next: { increment: 1 } }, create: { id, next: 2 } });
  return next - 1;
}
export const nextPurchaseNumber = (tx: Tx) => nextNumber(tx, 'purchase');

/** Records that a sale is paid in full, and gives it its invoice number. Never less than the total: nobody buys on credit. */
export async function takePayment(tx: Tx, sale: Pick<Sale, 'id' | 'total'>, payments: Paid[], receivedAt: Date, staffId: string) {
  const sum = payments.reduce((n, p) => n + p.amount, 0);
  if (sum !== sale.total) {
    const kes = (n: number) => `KES ${n.toLocaleString('en-KE')}`;
    throw new HttpError(422, `The total is ${kes(sale.total)}, but the payments add up to ${kes(sum)}`, 'payments');
  }
  await lockCash(tx);
  try {
    for (const { method, amount, code } of payments) {
      await tx.payment.create({ data: { saleId: sale.id, method, amount, code, liveCode: code, receivedAt, enteredById: staffId } });
    }
  } catch (err) {
    if (isTaken(err, 'live_code') || isTaken(err, 'liveCode')) throw new HttpError(409, 'That M-Pesa code was already used for another sale', 'code');
    throw err;
  }
  await tx.sale.update({ where: { id: sale.id }, data: { status: 'paid', paidAt: receivedAt, number: await nextNumber(tx, 'invoice') } });
}

/** The eggs leave the store. Only for a sale that is paid. */
export async function handOver(tx: Tx, sale: Pick<Sale, 'id' | 'eggs' | 'status'>, at: Date, staffId: string, override: string | null = null) {
  if (sale.status !== 'paid' && sale.status !== 'ready') throw new HttpError(409, sale.status === 'collected' ? 'These eggs were already handed over' : 'This order is not paid yet, so the eggs stay here');
  await changeStock(tx, at, Boolean(override), () =>
    tx.eggMovement.create({ data: { id: sale.id, type: 'sold', eggs: -sale.eggs, saleId: sale.id, happenedAt: at, enteredById: staffId, overrideReason: override } }));
  await tx.sale.update({ where: { id: sale.id }, data: { status: 'collected', collectedAt: at, handedOverById: staffId } });
}

/** Runs one change to sales at a time, together with the egg stock it depends on. */
export const sellingTurn = <T>(change: (tx: Tx) => Promise<T>) =>
  prisma.$transaction(async (tx) => {
    await lockEggs(tx);
    return change(tx);
  });

export async function findSale(tx: Tx, id: string) {
  const sale = await tx.sale.findUnique({ where: { id } });
  if (!sale) throw new HttpError(404, 'That sale was not found');
  return sale;
}

