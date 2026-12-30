import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { EGGS_PER_TRAY as TRAY } from '@shared/eggs';
import { addDays, dayStart, farmDay } from '@shared/time';

/*
 * Ten days of buying and selling to look at. The eggs are all dated before the demo's first store count, which settles the
 * stock, so they change no figure after it. Sales carry no invoice number: numbers belong to real sales.
 */
const BUYERS = ['Demo Hotel', 'Demo Shop', 'Demo Reseller'] as const;
const TYPES = ['hotel', 'shop', 'reseller'] as const;

export async function loadDemoBusiness(tx: Prisma.TransactionClient) {
  if (await tx.sale.count()) return;
  const at = (daysAgo: number, hour: number) => new Date(dayStart(addDays(farmDay(), -daysAgo)).getTime() + hour * 3_600_000);
  const id = () => crypto.randomUUID();
  const demo = true;
  const buyers = [];
  for (const [i, name] of BUYERS.entries()) buyers.push(await tx.customer.create({ data: { name, type: TYPES[i], demo } }));

  const eggs: Prisma.EggMovementCreateManyInput[] = [];
  const collections: Prisma.CollectionCreateManyInput[] = [];
  const sales: Prisma.SaleCreateManyInput[] = [];
  const payments: Prisma.PaymentCreateManyInput[] = [];
  for (let day = 13; day >= 4; day--) {
    const good = (50 + (day * 7) % 6) * TRAY;
    const round = id();
    eggs.push({ id: round, type: 'collected', eggs: good, happenedAt: at(day, 10), demo });
    collections.push({ id: round, session: 'morning', good, broken: day % 5 });
    for (const [i, share] of [20, 14, 10].entries()) {
      const trays = share + ((day * (i + 2)) % 5);
      const happenedAt = at(day, 11 + i);
      const sale = { id: id(), customerId: buyers[i].id, customerName: buyers[i].name, eggs: trays * TRAY, total: trays * 420 };
      sales.push({ ...sale, channel: 'counter', status: 'collected', perCrate: 420, perLooseEgg: 14, happenedAt, enteredAt: happenedAt, paidAt: happenedAt, collectedAt: happenedAt, demo });
      payments.push({ saleId: sale.id, method: i === 1 ? 'cash' : 'mpesa', amount: sale.total, receivedAt: happenedAt, enteredAt: happenedAt, ...(i !== 1 && { code: 'DEMO', verifiedAt: happenedAt }) });
      eggs.push({ id: sale.id, type: 'sold', eggs: -sale.eggs, saleId: sale.id, happenedAt, demo });
    }
  }
  // Movements point at their sales, and collections at their movements.
  await tx.sale.createMany({ data: sales });
  await tx.payment.createMany({ data: payments });
  await tx.eggMovement.createMany({ data: eggs });
  await tx.collection.createMany({ data: collections });

  const supplier = await tx.supplier.create({ data: { name: 'Demo Feeds', supplies: 'Layers mash, chick mash', demo } });
  const mash = await tx.item.upsert({ where: { name: 'Layers mash (demo)' }, update: {}, create: { name: 'Layers mash (demo)', kind: 'feed', unit: 'kg', lowAt: 1500, demo } });
  const trays = await tx.item.upsert({ where: { name: 'Egg trays (demo)' }, update: {}, create: { name: 'Egg trays (demo)', kind: 'packaging', unit: 'trays', lowAt: 200, demo } });
  const move = (itemId: string, type: 'received' | 'used' | 'count', n: number, day: number, hour: number): Prisma.ItemMovementCreateManyInput => ({ id: id(), itemId, type, ...(type === 'count' ? { counted: n } : { quantity: n }), happenedAt: at(day, hour), demo });
  await tx.itemMovement.createMany({
    data: [
      move(mash.id, 'count', 3000, 12, 7), move(mash.id, 'received', 3500, 6, 9), move(trays.id, 'count', 640, 10, 9), move(trays.id, 'used', -470, 3, 9),
      ...Array.from({ length: 11 }, (_, i) => move(mash.id, 'used', -(430 + (i % 3) * 20), 11 - i, 8)),
    ],
  });
  const expense = (amount: number, category: string, what: string, paidFrom: 'cash' | 'mpesa' | 'bank', day: number): Prisma.ExpenseCreateManyInput => ({ id: id(), amount, category, what, paidFrom, happenedAt: at(day, 9), enteredAt: at(day, 9), demo });
  await tx.expense.createMany({
    data: [
      { ...expense(171500, 'Feed', 'Layers mash, 70 bags of 50 kg (demo)', 'bank', 6), supplierId: supplier.id },
      expense(3500, 'Transport', 'Bringing feed from Kitale (demo)', 'cash', 6), expense(2800, 'Water and power', 'Electricity tokens (demo)', 'mpesa', 8), expense(1500, 'Repairs', 'Drinker nipples (demo)', 'cash', 5),
    ],
  });
}

/** Before the demo staff, customers, eggs and groups go. Things real records use are kept, as ordinary ones. */
export async function wipeDemoBusiness(tx: Prisma.TransactionClient) {
  const demo = true;
  await tx.payment.deleteMany({ where: { sale: { demo } } });
  await tx.eggMovement.deleteMany({ where: { sale: { demo } } });
  await tx.sale.deleteMany({ where: { demo } });
  await tx.expense.deleteMany({ where: { demo } });
  await tx.itemMovement.deleteMany({ where: { demo } });
  await tx.item.deleteMany({ where: { demo, movements: { none: {} }, lines: { none: {} } } });
  await tx.item.updateMany({ where: { demo }, data: { demo: false } });
  await tx.supplier.deleteMany({ where: { demo, purchases: { none: {} }, expenses: { none: {} } } });
  await tx.supplier.updateMany({ where: { demo }, data: { demo: false } });
  await tx.customer.updateMany({ where: { demo, sales: { some: {} } }, data: { demo: false } });
}
