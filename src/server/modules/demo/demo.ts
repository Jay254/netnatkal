import crypto from 'crypto';
import bcrypt from 'bcrypt';
import type { Laying, Prisma } from '@prisma/client';
import { addDays, dayStart, farmDay } from '@shared/time';
import prisma from '@server/services/prisma';
import { loadDemoBusiness, wipeDemoBusiness } from './business';
import { DEMO_CUSTOMER, DEMO_PASSWORD, DEMO_PIN, DEMO_STAFF } from './people';

/*
 * Data to try the app with, taken from the farm as described on 29 December 2026. Every row is marked `demo`,
 * so it can be shown as such and wiped. The even split of birds over rows is an assumption: all counts are provisional.
 */
type Row = { side: 'left' | 'right' | null; row: number };
const rows = (sides: Row['side'][]): Row[] => sides.flatMap((side) => [1, 2, 3, 4].map((row) => ({ side, row })));

const GROUPS: { name: string; note: string; house: string; rows: Row[] | null; birds: number; laying: (r: Row | null) => Laying }[] = [
  { name: 'Group A', note: 'Assumes birds are spread evenly over 8 rows', house: 'Group A cages', rows: rows(['left', 'right']), birds: 1000, laying: () => 'laying' },
  { name: 'Group B', note: 'Assumes birds are spread evenly over 8 rows', house: 'Group B cages', rows: rows(['left', 'right']), birds: 1000, laying: () => 'laying' },
  { name: 'Group C', note: 'Assumes birds are spread evenly over 4 rows. Only the top row is laying', house: 'Group C cages', rows: rows([null]), birds: 2000, laying: (r) => (r?.row === 1 ? 'laying' : 'not_laying') },
  { name: 'Group D', note: 'Young hens on the floor. They will move into cages', house: 'Group D pen', rows: null, birds: 2000, laying: () => 'not_laying' },
];

export async function loadDemo() {
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const pinHash = await bcrypt.hash(DEMO_PIN, 10);
  const happenedAt = new Date();

  await prisma.$transaction(async (tx) => {
    for (const staff of DEMO_STAFF) {
      await tx.staff.upsert({ where: { email: staff.email }, update: { password, active: true }, create: { ...staff, password, demo: true } });
    }
    const { name, phone } = DEMO_CUSTOMER;
    if (!(await tx.customerAccount.findUnique({ where: { phone } }))) {
      const customer = await tx.customer.create({ data: { name, phone, demo: true } });
      await tx.customerAccount.create({ data: { customerId: customer.id, phone, pinHash, privacyAcceptedAt: happenedAt } });
    }
    if (!(await tx.price.count())) await tx.price.create({ data: { perCrate: 420, perLooseEgg: 14, effectiveFrom: happenedAt } });

    for (const { name: groupName, note, house, rows: cageRows, birds, laying } of GROUPS) {
      if (await tx.flockGroup.findUnique({ where: { name: groupName } })) continue;
      const group = await tx.flockGroup.create({ data: { name: groupName, note, demo: true } });
      const homes: Prisma.PlaceCreateManyInput[] = cageRows?.map((r) => ({ kind: 'cage_row', house, ...r, demo: true })) ?? [{ kind: 'floor_pen', house, demo: true }];
      const places = await tx.place.createManyAndReturn({ data: homes });
      const common = { groupId: group.id, happenedAt, demo: true };
      await tx.flockEvent.createMany({
        data: places.flatMap((p): Prisma.FlockEventCreateManyInput[] => [
          { ...common, id: crypto.randomUUID(), placeId: p.id, type: 'count', birds: birds / places.length, provisional: true },
          { ...common, id: crypto.randomUUID(), placeId: p.id, type: 'status', laying: laying(p.row ? { side: p.side, row: p.row } : null) },
        ]),
      });
    }
    await loadDemoEggs(tx);
    await loadDemoBusiness(tx);
  }, { timeout: 60_000 });
}

/** Two days of eggs at the farm's usual 50 to 55 trays, and a gift waiting for approval. Only into an empty record. */
async function loadDemoEggs(tx: Prisma.TransactionClient) {
  if (await tx.eggMovement.count()) return;
  const at = (daysAgo: number, hour: number) => new Date(dayStart(addDays(farmDay(), -daysAgo)).getTime() + hour * 3_600_000);
  const worker = await tx.staff.findUnique({ where: { email: DEMO_STAFF[1].email } });
  const common = { demo: true, enteredById: worker?.id };
  const line = (data: Omit<Prisma.EggMovementUncheckedCreateInput, 'id'>) => tx.eggMovement.create({ data: { id: crypto.randomUUID(), ...common, ...data } });
  const round = (daysAgo: number, session: 'morning' | 'afternoon', good: number, broken: number) =>
    line({ type: 'collected', eggs: good, happenedAt: at(daysAgo, session === 'morning' ? 10 : 16), collection: { create: { session, good, broken, collectedById: worker?.id } } });

  await line({ type: 'count', counted: 40 * 30, happenedAt: at(3, 18), note: 'Demo: the record starts here' });
  await round(2, 'morning', 27 * 30 + 12, 6);
  await round(2, 'afternoon', 25 * 30 + 4, 3);
  await line({ type: 'broken', eggs: -8, reason: 'Dropped', happenedAt: at(2, 17) });
  await round(1, 'morning', 28 * 30 + 2, 4);
  await line({ type: 'home_use', eggs: -10, reason: 'Eaten at the farm', happenedAt: at(1, 12) });
  await round(1, 'afternoon', 24 * 30 + 19, 7);
  await line({ type: 'gift', eggs: -30, reason: 'Family', recipient: 'Demo Auntie', value: 420, approval: 'pending', happenedAt: at(1, 17) });
}

/** Removes demo rows. Anything real people have since added to is kept, and stops being marked as demo. */
export async function wipeDemo() {
  return prisma.$transaction(async (tx) => {
    await wipeDemoBusiness(tx);
    await tx.eggMovement.deleteMany({ where: { demo: true } });
    const groups = await tx.flockGroup.findMany({ where: { demo: true }, include: { events: { where: { demo: false }, take: 1 }, collections: { where: { movement: { demo: false } }, take: 1 }, batches: { take: 1 } } });
    const isUsed = (g: (typeof groups)[number]) => g.events.length + g.collections.length + g.batches.length > 0;
    const kept = groups.filter(isUsed);
    const gone = groups.filter((g) => !isUsed(g)).map((g) => g.id);
    await tx.flockEvent.deleteMany({ where: { demo: true, groupId: { in: gone } } });
    await tx.flockGroup.deleteMany({ where: { id: { in: gone } } });
    await tx.flockGroup.updateMany({ where: { id: { in: kept.map((g) => g.id) } }, data: { demo: false } });
    await tx.place.deleteMany({ where: { demo: true, events: { none: {} }, arrivedVia: { none: {} }, collections: { none: {} } } });
    await tx.place.updateMany({ where: { demo: true }, data: { demo: false } });

    await tx.customer.deleteMany({ where: { demo: true } });
    // A price nobody set is the demo one.
    await tx.price.deleteMany({ where: { setById: null } });
    // Demo staff who recorded something real are turned off instead, so the record still says who did it.
    const used = { OR: [{ flockEvents: { some: {} } }, { flockVoids: { some: {} } }, { eggEntries: { some: {} } }, { eggVoids: { some: {} } }, { eggApprovals: { some: {} } }, { collected: { some: {} } },
      { sales: { some: {} } }, { handovers: { some: {} } }, { saleVoids: { some: {} } }, { payments: { some: {} } }, { verified: { some: {} } }, { expenses: { some: {} } }, { expenseVoids: { some: {} } },
      { cashCloses: { some: {} } }, { itemEntries: { some: {} } }, { itemVoids: { some: {} } }, { purchases: { some: {} } }, { attendance: { some: {} } }, { attendanceEdits: { some: {} } }, { treatments: { some: {} } }, { treatmentVoids: { some: {} } }, { treatmentsGiven: { some: {} } }, { approvals: { some: {} } }] };
    const demoStaff = await tx.staff.findMany({ where: { demo: true, ...used }, select: { id: true } });
    await tx.staffSession.deleteMany({ where: { staff: { demo: true } } });
    await tx.staff.updateMany({ where: { id: { in: demoStaff.map((s) => s.id) } }, data: { active: false, demo: false } });
    await tx.staff.deleteMany({ where: { demo: true } });
    return { keptGroups: kept.map((g) => g.name) };
  }, { timeout: 60_000 });
}
