import type { FastifyInstance } from 'fastify';
import { COMPANY_FILE } from '@shared/brand';
import { addDays, dayStart, farmDay, formatDay } from '@shared/time';
import { HttpError } from '@server/lib/http';
import { range } from '@server/lib/range';
import { OWNER, OWNER_MANAGER } from '@server/middleware/access';
import { replay, stockBefore } from '@server/modules/eggs/ledger';
import { replay as flockAt } from '@server/modules/flock/ledger';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { reportWorkbook } from './workbook/workbook';

type Day = { day: string; collected: number; sold: number; cash: number; mpesa: number; refunds: number; spent: number };
const managers = { config: { access: OWNER_MANAGER } } as const;

/** Everything about some days, counted from the same records the pages show. Money given back counts on the day it was given back. */
export async function report(from: string, to: string) {
  const during = { gte: dayStart(from), lt: dayStart(addDays(to, 1)) };
  const [opening, lines, firstCount, payments, refunds, expenses, sales, deaths, groups] = await Promise.all([
    stockBefore(prisma, during.gte),
    prisma.eggMovement.findMany({ where: { voidedAt: null, happenedAt: during }, orderBy: [{ happenedAt: 'asc' }, { enteredAt: 'asc' }, { id: 'asc' }], include: { collection: { select: { broken: true } } } }),
    prisma.eggMovement.findFirst({ where: { type: 'count', voidedAt: null }, orderBy: [{ happenedAt: 'asc' }, { enteredAt: 'asc' }, { id: 'asc' }], select: { id: true } }),
    prisma.payment.findMany({ where: { receivedAt: during }, select: { method: true, amount: true, receivedAt: true } }),
    prisma.payment.findMany({ where: { refundedAt: during }, select: { method: true, amount: true, refundedAt: true } }),
    prisma.expense.findMany({ where: { voidedAt: null, happenedAt: during }, select: { amount: true, category: true, happenedAt: true } }),
    prisma.sale.findMany({ where: { paidAt: during, status: { not: 'voided' } }, select: { eggs: true, total: true, discount: true, customerName: true, customerId: true } }),
    prisma.flockEvent.aggregate({ where: { type: 'death', voidedAt: null, happenedAt: during }, _sum: { birds: true } }),
    prisma.flockGroup.findMany({ where: { active: true }, select: { events: { where: { voidedAt: null, happenedAt: { lt: during.lt } } } } }),
  ]);

  // Laying birds on the last day, for an estimated laying rate. One figure stands for every day, so it is never a count.
  const laying = { birds: 0, provisional: false };
  for (const g of groups) {
    try {
      for (const s of flockAt(g.events).values()) if (s.laying === 'laying' && s.birds > 0) { laying.birds += s.birds; laying.provisional ||= s.provisional; }
    } catch { /* a history that doesn't add up is left out; the Flock page shows the problem */ }
  }

  const days = new Map<string, Day>();
  for (let d = from; d <= to; d = addDays(d, 1)) days.set(d, { day: d, collected: 0, sold: 0, cash: 0, mpesa: 0, refunds: 0, spent: 0 });
  const on = (at: Date) => days.get(farmDay(at))!;

  const eggs = { opening, collected: 0, collectedHeld: 0, held: 0, released: 0, thrownAway: 0, brokenCollecting: 0, broken: 0, gifts: 0, homeUse: 0, sold: 0, returned: 0, firstCount: 0, difference: 0, closing: opening };
  const steps = replay(lines, opening);
  for (const { line, difference } of steps) {
    const n = line.eggs ?? 0;
    if (line.type === 'collected') { eggs.collected += n; eggs.collectedHeld += line.held ?? 0; eggs.brokenCollecting += line.collection?.broken ?? 0; on(line.happenedAt).collected += n + (line.held ?? 0); }
    else if (line.type === 'held') eggs.held -= n;
    else if (line.type === 'released') eggs.released += n;
    else if (line.type === 'thrown_away') eggs.thrownAway -= line.held!;
    else if (line.type === 'sold') { eggs.sold -= n; on(line.happenedAt).sold -= n; }
    else if (line.type === 'returned') eggs.returned += n;
    else if (line.type === 'broken') eggs.broken -= n;
    else if (line.type === 'gift') eggs.gifts -= n;
    else if (line.type === 'home_use') eggs.homeUse -= n;
    else if (line.id === firstCount?.id) eggs.firstCount += difference!;
    else eggs.difference += difference!;
  }
  eggs.closing = steps.at(-1)?.balance ?? opening;

  const money = { cash: 0, mpesa: 0, refunds: 0, income: 0, spent: 0, left: 0 };
  for (const p of payments) { money[p.method] += p.amount; on(p.receivedAt)[p.method] += p.amount; }
  for (const r of refunds) { money.refunds += r.amount; on(r.refundedAt!).refunds += r.amount; }
  const kinds = new Map<string, number>();
  for (const e of expenses) {
    money.spent += e.amount;
    on(e.happenedAt).spent += e.amount;
    kinds.set(e.category, (kinds.get(e.category) ?? 0) + e.amount);
  }
  money.income = money.cash + money.mpesa - money.refunds;
  money.left = money.income - money.spent;

  const buyers = new Map<string, { name: string; eggs: number; total: number; sales: number }>();
  for (const s of sales) {
    const key = s.customerId ?? 'walk-in';
    const b = buyers.get(key) ?? { name: s.customerId ? s.customerName : 'Walk-in', eggs: 0, total: 0, sales: 0 };
    buyers.set(key, { ...b, eggs: b.eggs + s.eggs, total: b.total + s.total, sales: b.sales + 1 });
  }
  return {
    from, to, days: [...days.values()], eggs, money,
    sales: { count: sales.length, eggs: sales.reduce((n, s) => n + s.eggs, 0), total: sales.reduce((n, s) => n + s.total, 0), discounts: sales.reduce((n, s) => n + s.discount, 0) },
    birdsDied: deaths._sum.birds ?? 0, laying,
    expenses: [...kinds].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    buyers: [...buyers.values()].sort((a, b) => b.total - a.total).slice(0, 10),
  };
}

export async function reportRoutes(app: FastifyInstance) {
  /** The owner chooses any days up to a year. The manager sees one day at a time. */
  app.get<{ Querystring: { from?: string; to?: string } }>('/', managers, async (req) => {
    const today = farmDay();
    const { from, to } = range(req.query, today, today);
    if (req.staff.role !== 'owner' && from !== to) throw new HttpError(403, 'Reports over more than one day are for the owner');
    return report(from, to);
  });

  /** The same days as an Excel workbook, with every record behind the figures. It holds all the farm's data, so only the owner gets it. */
  app.get<{ Querystring: { from?: string; to?: string } }>('/workbook', { config: { access: OWNER } }, async (req, res) => {
    const today = farmDay();
    const { from, to } = range(req.query, today, today);
    const file = await reportWorkbook(from, to);
    // "1 Dec – 30 Dec 2026": the first day's year only when the days cross into a new year.
    const day = (d: string) => formatDay(dayStart(d));
    const days = from === to ? day(from) : `${from.slice(0, 4) === to.slice(0, 4) ? day(from).replace(/ \d{4}$/, '') : day(from)} – ${day(to)}`;
    await audit(prisma, req, { action: 'Downloaded the Excel report', description: days });
    return res
      .header('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('content-disposition', `attachment; filename="${COMPANY_FILE}_Farm_Report_${from}_to_${to}.xlsx"`)
      .header('cache-control', 'no-store')
      .send(file);
  });

  /** The owner's first page: everything earned since the first sale, and the last things that moved money. */
  app.get('/overview', { config: { access: OWNER } }, async () => {
    const month = { gte: dayStart(`${farmDay().slice(0, 8)}01`) };
    const amount = { _sum: { amount: true } } as const;
    const sale = { select: { id: true, number: true, customerName: true } } as const;
    const latest = 7;
    const [kept, inMonth, backInMonth, sales, payments, refunds, expenses] = await Promise.all([
      prisma.payment.groupBy({ by: ['method'], where: { refundedAt: null }, ...amount }),
      prisma.payment.aggregate({ where: { receivedAt: month }, ...amount }),
      prisma.payment.aggregate({ where: { refundedAt: month }, ...amount }),
      prisma.sale.aggregate({ where: { status: { in: ['paid', 'ready', 'collected'] } }, _count: true, _min: { paidAt: true } }),
      prisma.payment.findMany({ orderBy: { receivedAt: 'desc' }, take: latest, include: { sale } }),
      prisma.payment.findMany({ where: { refundedAt: { not: null } }, orderBy: { refundedAt: 'desc' }, take: latest, include: { sale } }),
      prisma.expense.findMany({ where: { voidedAt: null }, orderBy: { happenedAt: 'desc' }, take: latest, include: { supplier: { select: { name: true } } } }),
    ]);
    const of = (method: 'cash' | 'mpesa') => kept.find((k) => k.method === method)?._sum.amount ?? 0;
    const paid = (p: (typeof payments)[number]) => ({ saleId: p.sale.id, who: p.sale.customerName, number: p.sale.number, method: p.method as string, code: p.code });
    return {
      revenue: { total: of('cash') + of('mpesa'), cash: of('cash'), mpesa: of('mpesa'), sales: sales._count, since: sales._min.paidAt, thisMonth: (inMonth._sum.amount ?? 0) - (backInMonth._sum.amount ?? 0) },
      latest: [
        ...payments.map((p) => ({ id: p.id, kind: 'in', at: p.receivedAt, amount: p.amount, ...paid(p) })),
        ...refunds.map((p) => ({ id: `${p.id}-back`, kind: 'refund', at: p.refundedAt!, amount: -p.amount, ...paid(p) })),
        ...expenses.map((e) => ({ id: e.id, kind: 'spent', at: e.happenedAt, amount: -e.amount, saleId: null, who: e.supplier?.name ?? e.what, number: null, method: e.paidFrom as string, code: null })),
      ].sort((a, b) => +b.at - +a.at).slice(0, latest),
    };
  });

  /** What is waiting for someone, for the first page. */
  app.get('/waiting', managers, async () => {
    const [codes, unchecked, packed, bills, items] = await Promise.all([
      prisma.sale.count({ where: { status: 'awaiting_payment', claimedCode: { not: null } } }),
      prisma.payment.aggregate({ where: { method: 'mpesa', verifiedAt: null, refundedAt: null }, _count: true, _sum: { amount: true } }),
      prisma.sale.findMany({ where: { status: { in: ['paid', 'ready'] } }, select: { eggs: true, paidAt: true } }),
      prisma.purchase.findMany({ where: { status: 'received', expenses: { none: { voidedAt: null } }, total: { gt: 0 } }, select: { total: true } }),
      prisma.item.findMany({ where: { active: true, lowAt: { not: null } }, include: { movements: { where: { voidedAt: null }, orderBy: [{ happenedAt: 'asc' }, { enteredAt: 'asc' }, { id: 'asc' }] } } }),
    ]);
    const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000);
    const stockOf = (i: (typeof items)[number]) => i.movements.reduce((n, m) => (m.type === 'count' ? m.counted! : n + m.quantity!), 0);
    return {
      codes, uncheckedPayments: unchecked._count, uncheckedAmount: unchecked._sum.amount ?? 0,
      orders: packed.length, oldOrders: packed.filter((o) => o.paidAt! < threeDaysAgo).length,
      bills: bills.length, owed: bills.reduce((n, b) => n + b.total, 0),
      low: items.filter((i) => stockOf(i) <= i.lowAt!).map((i) => i.name),
    };
  });
}
