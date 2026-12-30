import type { Prisma } from '@prisma/client';
import prisma from '@server/services/prisma';

type Tx = Prisma.TransactionClient;

/** Cash entries and closing the day take turns, so a close never misses or repeats one. */
export const lockCash = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('cash_box'))`;

/**
 * What should be in the cash box: what the last close left there, and everything entered since.
 * It goes by when things were entered, not when they happened, so a late entry lands in exactly one close.
 */
export async function cashBox(tx: Tx = prisma) {
  const last = await tx.cashClose.findFirst({ orderBy: { closedAt: 'desc' }, include: { closedBy: { select: { name: true } } } });
  const since = { gt: last?.closedAt ?? new Date(0) };
  const [cashIn, refunds, spent, unspent] = await Promise.all([
    tx.payment.aggregate({ where: { method: 'cash', enteredAt: since, sale: { demo: false } }, _sum: { amount: true } }),
    tx.payment.aggregate({ where: { method: 'cash', refundedAt: since, sale: { demo: false } }, _sum: { amount: true } }),
    tx.expense.aggregate({ where: { paidFrom: 'cash', enteredAt: since, demo: false }, _sum: { amount: true } }),
    // An expense cancelled now but entered before the last close was already taken off there.
    tx.expense.aggregate({ where: { paidFrom: 'cash', voidedAt: since, demo: false }, _sum: { amount: true } }),
  ]);
  const opening = last ? last.counted - last.takenOut : 0;
  const box = { opening, cashIn: cashIn._sum.amount ?? 0, refunds: refunds._sum.amount ?? 0, spent: (spent._sum.amount ?? 0) - (unspent._sum.amount ?? 0) };
  return { ...box, expected: box.opening + box.cashIn - box.refunds - box.spent, last };
}
