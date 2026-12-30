import crypto from 'crypto';
import type { FlockEvent, Prisma, Treatment } from '@prisma/client';
import { withdrawalEnd } from '@shared/health';
import { stockBefore } from '@server/modules/eggs/ledger';
import { replay } from '@server/modules/flock/ledger';

type Tx = Prisma.TransactionClient;

const EVENTS = { where: { voidedAt: null } } as const;
/** Whether a group's eggs can be among the others. Birds nobody wrote a laying status for, or not counted at all, may well lay. */
function laysAt(events: FlockEvent[], at: Date) {
  const places = [...replay(events.filter((e) => e.happenedAt <= at)).values()];
  return !places.length || places.some((p) => p.birds > 0 && (p.laying === null || p.laying === 'laying'));
}

/** The withdrawal periods running at a moment. `lays`: that group's eggs may be among the others. */
export async function holdsAt(tx: Tx, at: Date) {
  const found = await tx.treatment.findMany({
    where: { voidedAt: null, happenedAt: { lte: at }, OR: [{ withdrawalDays: null }, { withdrawalDays: { gt: 0 } }] },
    include: { product: { select: { name: true } }, batch: { select: { groupId: true, group: { select: { name: true, events: EVENTS } } } } },
    orderBy: { happenedAt: 'desc' },
  });
  return found.flatMap(({ id, happenedAt, withdrawalDays, eggsApart, product, batch }) => {
    const until = withdrawalEnd(happenedAt, withdrawalDays);
    return until && until <= at ? [] : [{ id, product: product.name, groupId: batch.groupId, group: batch.group.name, until, eggsApart, lays: laysAt(batch.group.events, at) }];
  });
}

/** Whether a collection may not be sold. Eggs counted together are all affected, unless that group's were kept apart. */
export const isHeld = (holds: Awaited<ReturnType<typeof holdsAt>>, round: { groupId: string | null; apart: boolean }) =>
  holds.some((h) => (round.groupId ? h.groupId === round.groupId : h.lays && (!h.eggsApart || round.apart)));

/**
 * A treatment entered late: eggs collected since then went into the store as good ones. As many as are still there move to
 * the held pile now. `gone`: how many have already left, sold or not. Needs the egg lock.
 */
export async function holdCollected(tx: Tx, treatment: Treatment, groupId: string, reason: string): Promise<{ held: number; gone: number }> {
  const until = withdrawalEnd(treatment.happenedAt, treatment.withdrawalDays);
  if (until && until <= treatment.happenedAt) return { held: 0, gone: 0 };
  const [collections, moved, events] = await Promise.all([
    tx.eggMovement.findMany({ where: { type: 'collected', voidedAt: null, eggs: { gt: 0 }, happenedAt: { gte: treatment.happenedAt, ...(until && { lt: until }) } }, include: { collection: true } }),
    tx.eggMovement.aggregate({ where: { type: 'held', voidedAt: null, happenedAt: { gte: treatment.happenedAt } }, _sum: { held: true } }),
    tx.flockEvent.findMany({ where: { groupId, voidedAt: null } }),
  ]);
  const affected = collections.reduce((n, m) => {
    const from = m.collection!.groupId;
    return n + ((from ? from === groupId : !treatment.eggsApart && laysAt(events, m.happenedAt)) ? m.eggs! : 0);
  }, 0) - (moved._sum.held ?? 0);
  if (affected <= 0) return { held: 0, gone: 0 };
  const held = Math.min(affected, Math.max(0, await stockBefore(tx)));
  if (held) {
    await tx.eggMovement.create({ data: { id: crypto.randomUUID(), type: 'held', eggs: -held, held, reason, happenedAt: new Date(), enteredById: treatment.enteredById, treatmentId: treatment.id } });
  }
  return { held, gone: affected - held };
}
