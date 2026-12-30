import type { EggMovement, Prisma } from '@prisma/client';
import { formatEggs } from '@shared/eggs';
import { HttpError } from '@server/lib/http';

type Line = Pick<EggMovement, 'id' | 'type' | 'eggs' | 'counted'>;
export type Step<T> = { line: T; balance: number; /** Counts only: counted minus what the record said. */ difference: number | null };

const ORDER = [{ happenedAt: 'asc' }, { enteredAt: 'asc' }, { id: 'asc' }] satisfies Prisma.EggMovementOrderByWithRelationInput[];
const NEWEST = [{ happenedAt: 'desc' }, { enteredAt: 'desc' }, { id: 'desc' }] satisfies Prisma.EggMovementOrderByWithRelationInput[];

/** Goes through movements in order. `closing = opening + in - out ± count differences` holds at every step. */
export function replay<T extends Line>(lines: T[], opening = 0): Step<T>[] {
  let balance = opening;
  return lines.map((line) => {
    if (line.type === 'count') {
      const difference = line.counted! - balance;
      balance = line.counted!;
      return { line, balance, difference };
    }
    balance += line.eggs!;
    return { line, balance, difference: null };
  });
}

/** Eggs a withdrawal period keeps from sale. They are never part of the stock. */
export async function heldEggs(tx: Prisma.TransactionClient): Promise<number> {
  return (await tx.eggMovement.aggregate({ where: { voidedAt: null }, _sum: { held: true } }))._sum.held ?? 0;
}

/** Whoever changes the stock, or relies on it, does so one at a time. */
export const lockEggs = (tx: Prisma.TransactionClient) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('egg_stock'))`;

/** Eggs in the store just before a moment. A count settles everything before it, so older lines needn't be read. */
export async function stockBefore(tx: Prisma.TransactionClient, at?: Date): Promise<number> {
  const before = { voidedAt: null, ...(at && { happenedAt: { lt: at } }) };
  const count = await tx.eggMovement.findFirst({ where: { ...before, type: 'count' }, orderBy: NEWEST });
  const lines = await tx.eggMovement.findMany({
    where: { AND: [before, count ? { happenedAt: { gte: count.happenedAt } } : {}] },
    orderBy: ORDER,
    select: { id: true, type: true, eggs: true, counted: true },
  });
  return replay(lines).at(-1)?.balance ?? 0;
}

/** Every step from a moment on, without voided lines. */
async function stepsFrom(tx: Prisma.TransactionClient, at: Date) {
  const lines = await tx.eggMovement.findMany({ where: { voidedAt: null, happenedAt: { gte: at } }, orderBy: ORDER });
  return replay(lines, await stockBefore(tx, at));
}

/**
 * Makes a change to the ledger and refuses it when it leaves fewer than zero eggs at any moment from `at` on.
 * What was already below zero and isn't made worse is left alone. `allowed`: the owner has given a reason.
 */
export async function changeStock<T>(tx: Prisma.TransactionClient, at: Date, allowed: boolean, change: () => Promise<T>): Promise<T> {
  const opening = await stockBefore(tx, at);
  const before = new Map((await stepsFrom(tx, at)).map((s) => [s.line.id, s.balance]));
  const result = await change();
  if (allowed) return result;

  let previous = opening;
  let lowest = 0;
  let removed = 0;
  for (const { line, balance } of await stepsFrom(tx, at)) {
    const isNew = !before.has(line.id);
    if (isNew && line.type !== 'count') removed = Math.max(0, previous - balance);
    if (balance < 0 && balance < (before.get(line.id) ?? previous)) lowest = Math.min(lowest, balance);
    previous = balance;
  }
  if (lowest < 0) {
    throw new HttpError(409, removed > 0
      ? `The record shows only ${formatEggs(Math.max(0, removed + lowest))} to take from. If that is wrong, count the store first.`
      : 'Some of these eggs have already left the store, so the record would go below zero. Count the store instead.', 'override');
  }
  return result;
}
