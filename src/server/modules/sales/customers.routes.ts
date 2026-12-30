import bcrypt from 'bcrypt';
import type { FastifyInstance } from 'fastify';
import { customerSchema, resetPinSchema } from '@shared/schemas';
import { HttpError, read } from '@server/lib/http';
import { customerSessions, OWNER_MANAGER } from '@server/middleware/access';
import { forgetPinFailures } from '@server/modules/shop/shop.routes';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { SALE_DETAILS, saleView } from './sales';

type ById = { Params: { id: string } };
const managers = { config: { access: OWNER_MANAGER } } as const;
const STANDS = { status: { in: ['paid', 'ready', 'collected'] as ('paid' | 'ready' | 'collected')[] } };

export default async function customerRoutes(app: FastifyInstance) {
  app.get('/', managers, async () => {
    const [customers, totals] = await Promise.all([
      prisma.customer.findMany({ orderBy: { name: 'asc' }, include: { account: { select: { active: true } } } }),
      prisma.sale.groupBy({ by: ['customerId'], where: { ...STANDS, customerId: { not: null } }, _sum: { eggs: true, total: true }, _count: true, _max: { paidAt: true } }),
    ]);
    const byId = new Map(totals.map((t) => [t.customerId, t]));
    return {
      customers: customers.map((c) => {
        const t = byId.get(c.id);
        return { id: c.id, name: c.name, phone: c.phone, type: c.type, demo: c.demo, hasAccount: Boolean(c.account), sales: t?._count ?? 0, eggs: t?._sum.eggs ?? 0, spent: t?._sum.total ?? 0, lastAt: t?._max.paidAt ?? null };
      }),
    };
  });

  app.get<ById>('/:id', managers, async (req) => {
    const customer = await prisma.customer.findUnique({ where: { id: req.params.id }, include: { sales: { include: SALE_DETAILS, orderBy: { enteredAt: 'desc' }, take: 50 } } });
    if (!customer) throw new HttpError(404, 'That customer was not found');
    return { sales: customer.sales.map(saleView) };
  });

  app.post('/', managers, async (req, res) => {
    const input = read(customerSchema, req.body);
    const customer = await prisma.$transaction(async (tx) => {
      const same = input.phone && (await tx.customer.findFirst({ where: { phone: input.phone } }));
      if (same) throw new HttpError(409, `${same.name} already has this number`, 'phone');
      const created = await tx.customer.create({ data: input });
      await audit(tx, req, { action: 'Added a customer', description: input.name, entity: 'customers', entityId: created.id, after: input });
      return created;
    });
    return res.status(201).send({ id: customer.id });
  });

  app.put<ById>('/:id', managers, async (req) => {
    const input = read(customerSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const before = await tx.customer.findUnique({ where: { id }, include: { account: { select: { phone: true } } } });
      if (!before) throw new HttpError(404, 'That customer was not found');
      // They sign in with it, so only they decide it.
      if (before.account && input.phone !== before.phone) throw new HttpError(409, 'This customer signs in with that number, so it can\'t be changed here', 'phone');
      await tx.customer.update({ where: { id }, data: input });
      await audit(tx, req, { action: 'Changed a customer', description: input.name, entity: 'customers', entityId: id, before: { name: before.name, phone: before.phone, type: before.type }, after: input });
    });
    customerSessions.forget();
    return { id };
  });

  /** For a forgotten PIN, after staff have made sure who is asking. Signs the customer out everywhere. */
  app.post<ById>('/:id/pin', managers, async (req) => {
    const { pin } = read(resetPinSchema, req.body);
    const { id } = req.params;
    const pinHash = await bcrypt.hash(pin, 10);
    const phone = await prisma.$transaction(async (tx) => {
      const account = await tx.customerAccount.findUnique({ where: { customerId: id }, include: { customer: true } });
      if (!account) throw new HttpError(404, 'This customer has no account to sign in with');
      await tx.customerAccount.update({ where: { id: account.id }, data: { pinHash } });
      await tx.customerSession.deleteMany({ where: { accountId: account.id } });
      await audit(tx, req, { action: 'Set a customer\'s new PIN', description: account.customer.name, entity: 'customers', entityId: id });
      return account.phone;
    });
    customerSessions.forget();
    await forgetPinFailures(phone);
    return { id };
  });
}
