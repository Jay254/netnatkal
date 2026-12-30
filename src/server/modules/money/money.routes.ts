import type { FastifyInstance } from 'fastify';
import { cashCloseSchema, expenseSchema, reasonSchema } from '@shared/schemas';
import { addDays, dayStart, farmDay } from '@shared/time';
import { HttpError, read } from '@server/lib/http';
import { range } from '@server/lib/range';
import { OWNER_MANAGER } from '@server/middleware/access';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { cashBox, lockCash } from './cash';

type ById = { Params: { id: string } };
const managers = { config: { access: OWNER_MANAGER } } as const;
const NAMES = { select: { name: true } } as const;
const kes = (n: number) => `KES ${n.toLocaleString('en-KE')}`;

export async function expenseRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { from?: string; to?: string } }>('/', managers, async (req) => {
    const today = farmDay();
    const { from, to } = range(req.query, addDays(today, -29), today);
    const [expenses, suppliers] = await Promise.all([
      prisma.expense.findMany({ where: { happenedAt: { gte: dayStart(from), lt: dayStart(addDays(to, 1)) } }, include: { supplier: NAMES, enteredBy: NAMES, voidedBy: NAMES }, orderBy: [{ happenedAt: 'desc' }, { enteredAt: 'desc' }], take: 1000 }),
      prisma.supplier.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    ]);
    return {
      from, to, suppliers,
      expenses: expenses.map((e) => ({
        id: e.id, amount: e.amount, category: e.category, what: e.what, paidFrom: e.paidFrom, supplier: e.supplier?.name ?? null, demo: e.demo,
        happenedAt: e.happenedAt, enteredBy: e.enteredBy?.name ?? 'Demo data', voided: e.voidedAt ? { by: e.voidedBy?.name ?? null, reason: e.voidReason } : null,
      })),
    };
  });

  app.post('/', managers, async (req, res) => {
    const input = read(expenseSchema, req.body);
    const repeated = await prisma.$transaction(async (tx) => {
      await lockCash(tx);
      const sent = await tx.expense.findUnique({ where: { id: input.id } });
      if (sent) {
        if (sent.enteredById !== req.staff.id || sent.amount !== input.amount || sent.what !== input.what) throw new HttpError(409, 'Your first try was already saved with different details. Check the list before entering it again.');
        return true;
      }
      if (input.supplierId && !(await tx.supplier.findUnique({ where: { id: input.supplierId } }))) throw new HttpError(422, 'That supplier was not found', 'supplierId');
      await tx.expense.create({ data: { ...input, enteredById: req.staff.id } });
      await audit(tx, req, { action: 'Recorded an expense', description: `${kes(input.amount)}, ${input.what}`, entity: 'expenses', entityId: input.id, after: input });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id: input.id });
  });

  app.post<ById>('/:id/void', managers, async (req) => {
    const { reason } = read(reasonSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockCash(tx);
      const found = await tx.expense.findUnique({ where: { id } });
      if (!found) throw new HttpError(404, 'That expense was not found');
      if (found.voidedAt) throw new HttpError(409, 'This expense was already cancelled');
      await tx.expense.update({ where: { id }, data: { voidedAt: new Date(), voidedById: req.staff.id, voidReason: reason } });
      await audit(tx, req, { action: 'Cancelled an expense', description: `${kes(found.amount)}, ${found.what}: ${reason}`, entity: 'expenses', entityId: id, before: found });
    });
    return { id };
  });
}

export async function closeRoutes(app: FastifyInstance) {
  app.get('/', managers, async () => {
    const [{ last, ...box }, closes] = await Promise.all([cashBox(), prisma.cashClose.findMany({ orderBy: { closedAt: 'desc' }, take: 60, include: { closedBy: NAMES } })]);
    return {
      box, lastAt: last?.closedAt ?? null,
      closes: closes.map((c) => {
        const expected = c.opening + c.cashIn - c.refunds - c.spent;
        return { id: c.id, closedAt: c.closedAt, by: c.closedBy?.name ?? null, opening: c.opening, cashIn: c.cashIn, refunds: c.refunds, spent: c.spent, expected, counted: c.counted, difference: c.counted - expected, takenOut: c.takenOut, note: c.note };
      }),
    };
  });

  app.post('/', managers, async (req, res) => {
    const { id, counted, takenOut, note } = read(cashCloseSchema, req.body);
    const repeated = await prisma.$transaction(async (tx) => {
      await lockCash(tx);
      const sent = await tx.cashClose.findUnique({ where: { id } });
      if (sent) {
        if (sent.counted !== counted || sent.takenOut !== takenOut) throw new HttpError(409, 'Your first try was already saved with different amounts');
        return true;
      }
      const { expected, last, opening, cashIn, refunds, spent } = await cashBox(tx);
      const difference = counted - expected;
      // The first close is where the cash record starts, so there is nothing to explain yet.
      if (difference !== 0 && last && !note) throw new HttpError(422, `That is ${kes(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} than expected. Say what you think happened.`, 'note');
      await tx.cashClose.create({ data: { id, opening, cashIn, refunds, spent, counted, takenOut, note, closedById: req.staff.id } });
      await audit(tx, req, { action: 'Closed the day', description: `Counted ${kes(counted)}, expected ${kes(expected)}, took out ${kes(takenOut)}`, entity: 'cash_closes', entityId: id, after: { counted, takenOut, note } });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id });
  });
}
