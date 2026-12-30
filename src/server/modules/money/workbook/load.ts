import { dueOf } from '@shared/health';
import { addDays, dayStart, farmDay } from '@shared/time';
import { heldEggs, replay as replayEggs, stockBefore } from '@server/modules/eggs/ledger';
import { replay as replayFlock } from '@server/modules/flock/ledger';
import prisma from '@server/services/prisma';

const NAME = { select: { name: true } } as const;
const PLACE = { select: { kind: true, house: true, side: true, row: true } } as const;
const ORDER = [{ happenedAt: 'asc' as const }, { enteredAt: 'asc' as const }, { id: 'asc' as const }];
export const LOG_ROWS = 5000;
const plainDay = (at: Date | null) => at && at.toISOString().slice(0, 10);

/** Everything the report is written from. What happened is taken for the chosen days; lists and stocks are as they are now. */
export async function loadReport(from: string, to: string) {
  const during = { gte: dayStart(from), lt: dayStart(addDays(to, 1)) };
  const today = farmDay();
  const [business, opening, held, eggs, firstCount, sales, payments, expenses, closes, customers, groups, flockEvents, batches, products, treatments, items, stockMoves, purchases, suppliers, attendance, staff, prices, activity, places] = await Promise.all([
    prisma.businessDetails.findUniqueOrThrow({ where: { id: 1 } }),
    stockBefore(prisma, during.gte),
    heldEggs(prisma),
    prisma.eggMovement.findMany({ where: { happenedAt: during }, orderBy: ORDER, include: { collection: { include: { group: NAME, place: PLACE, collectedBy: NAME } }, enteredBy: NAME, sale: { select: { number: true, customerName: true } } } }),
    prisma.eggMovement.findFirst({ where: { type: 'count', voidedAt: null }, orderBy: ORDER, select: { id: true } }),
    // Orders still open are listed whenever they were made, because someone has to finish them.
    prisma.sale.findMany({ where: { OR: [{ paidAt: during }, { paidAt: null, happenedAt: during }, { status: { in: ['paid', 'ready'] } }, { status: 'awaiting_payment', claimedCode: { not: null } }] }, orderBy: [{ happenedAt: 'asc' }, { enteredAt: 'asc' }], include: { customer: { select: { type: true } }, enteredBy: NAME, handedOverBy: NAME, payments: { select: { method: true } } } }),
    prisma.payment.findMany({ where: { OR: [{ receivedAt: during }, { refundedAt: during }, { method: 'mpesa', verifiedAt: null, refundedAt: null }] }, orderBy: [{ receivedAt: 'asc' }, { id: 'asc' }], include: { sale: { select: { number: true, customerName: true, demo: true } }, enteredBy: NAME, verifiedBy: NAME } }),
    prisma.expense.findMany({ where: { happenedAt: during }, orderBy: ORDER, include: { supplier: NAME, purchase: { select: { number: true } }, enteredBy: NAME } }),
    prisma.cashClose.findMany({ where: { closedAt: during }, orderBy: { closedAt: 'asc' }, include: { closedBy: NAME } }),
    prisma.customer.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], include: { account: { select: { active: true } } } }),
    prisma.flockGroup.findMany({ orderBy: { name: 'asc' }, include: { events: { where: { voidedAt: null } } } }),
    prisma.flockEvent.findMany({ where: { happenedAt: during }, orderBy: ORDER, include: { group: NAME, place: PLACE, toPlace: PLACE, enteredBy: NAME } }),
    prisma.flockBatch.findMany({ orderBy: [{ group: { name: 'asc' } }, { name: 'asc' }], include: { group: NAME } }),
    prisma.healthProduct.findMany({ orderBy: { name: 'asc' }, include: { rules: { where: { active: true } }, approvedBy: NAME } }),
    prisma.treatment.findMany({ orderBy: ORDER, include: { product: NAME, batch: { select: { name: true, group: NAME } }, enteredBy: NAME, givenBy: NAME } }),
    prisma.item.findMany({ orderBy: [{ kind: 'asc' }, { name: 'asc' }], include: { movements: { where: { voidedAt: null }, orderBy: ORDER, select: { type: true, quantity: true, counted: true } } } }),
    prisma.itemMovement.findMany({ where: { happenedAt: during }, orderBy: ORDER, include: { item: { select: { name: true, unit: true } }, group: NAME, purchase: { select: { number: true } }, enteredBy: NAME } }),
    prisma.purchase.findMany({ where: { OR: [{ createdAt: during }, { receivedAt: during }, { status: 'ordered' }, { status: 'received', total: { gt: 0 }, expenses: { none: { voidedAt: null } } }] }, orderBy: { number: 'asc' }, include: { supplier: NAME, enteredBy: NAME, lines: { include: { item: { select: { name: true, unit: true } } } }, expenses: { where: { voidedAt: null }, select: { happenedAt: true } } } }),
    prisma.supplier.findMany({ orderBy: { name: 'asc' } }),
    prisma.attendance.findMany({ where: { day: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } }, orderBy: [{ day: 'asc' }, { inAt: 'asc' }], include: { staff: NAME, changedBy: NAME } }),
    // Named one by one, so a password can never come along.
    prisma.staff.findMany({ orderBy: [{ role: 'asc' }, { name: 'asc' }], select: { name: true, role: true, phone: true, email: true, active: true, mustChangePassword: true, demo: true, createdAt: true } }),
    prisma.price.findMany({ orderBy: { effectiveFrom: 'asc' }, include: { setBy: NAME } }),
    prisma.auditEvent.findMany({ where: { createdAt: during }, orderBy: { createdAt: 'desc' }, take: LOG_ROWS, select: { createdAt: true, userName: true, action: true, description: true } }),
    prisma.place.findMany(),
  ]);

  const counted = new Map(replayEggs(eggs.filter((e) => !e.voidedAt), opening).map((s) => [s.line.id, s]));
  const placeOf = new Map(places.map((p) => [p.id, p]));
  const standing = treatments.filter((t) => !t.voidedAt);
  return {
    from, to, today, during, business, opening, held, sales, payments, expenses, closes, customers, flockEvents, batches, products, stockMoves, purchases, suppliers, attendance, staff, prices, activity, groups,
    eggs: eggs.map((e) => ({ ...e, first: e.id === firstCount?.id, change: e.type === 'count' ? counted.get(e.id)?.difference ?? null : e.eggs, after: counted.get(e.id)?.balance ?? null })),
    birds: groups.flatMap((g) => [...replayFlock(g.events)].filter(([, s]) => s.birds > 0).map(([id, state]) => ({ group: g, place: placeOf.get(id)!, ...state }))),
    items: items.map(({ movements, ...i }) => ({ ...i, stock: movements.reduce((n, m) => (m.type === 'count' ? m.counted! : n + m.quantity!), 0) })),
    treatments: treatments.filter((t) => t.happenedAt >= during.gte && t.happenedAt < during.lt),
    due: batches.filter((b) => b.active).flatMap((batch) => products.filter((p) => p.active && p.approvedAt).flatMap((product) => {
      const given = standing.filter((t) => t.batchId === batch.id && t.productId === product.id).map((t) => ({ ruleId: t.ruleId, day: farmDay(t.happenedAt) }));
      return product.rules.map((rule) => ({ batch, product, rule, ...dueOf(rule, { hatchedOn: plainDay(batch.hatchedOn), remindersFrom: plainDay(batch.remindersFrom) }, given, today) }));
    })),
  };
}
export type ReportData = Awaited<ReturnType<typeof loadReport>>;
