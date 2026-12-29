import type { Prisma } from '@prisma/client';
import prisma from '@server/services/prisma';

/** The price that applied at a moment, or null if none was set by then. Sales copy it, so later changes don't touch them. */
export function priceAt(at = new Date(), tx: Prisma.TransactionClient = prisma) {
  return tx.price.findFirst({ where: { effectiveFrom: { lte: at } }, orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }] });
}
