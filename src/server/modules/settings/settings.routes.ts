import type { FastifyInstance } from 'fastify';
import { businessSchema, countingModeSchema, priceSchema } from '@shared/schemas';
import { addDays, dayStart, farmDay } from '@shared/time';
import { HttpError, read } from '@server/lib/http';
import { range } from '@server/lib/range';
import { OWNER, OWNER_MANAGER } from '@server/middleware/access';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { lockEggs } from '@server/modules/eggs/ledger';
import { priceAt } from './prices';

const ownerOnly = { config: { access: OWNER } } as const;
/** Besides everything starting "Signed ": the log's sign-in and password entries, shown apart from the changes. */
const SIGN_IN_ACTIONS = ['Changed own password', 'Changed own PIN', 'Gave staff a new password', 'Reset password by email'];

export default async function settingsRoutes(app: FastifyInstance) {
  app.get('/price', { config: { access: OWNER_MANAGER } }, async () => {
    const [current, history] = await Promise.all([
      priceAt(),
      prisma.price.findMany({ orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }], take: 50, include: { setBy: { select: { name: true } } } }),
    ]);
    return {
      current: current && { perCrate: current.perCrate, perLooseEgg: current.perLooseEgg, effectiveFrom: current.effectiveFrom },
      history: history.map((p) => ({ id: p.id, perCrate: p.perCrate, perLooseEgg: p.perLooseEgg, effectiveFrom: p.effectiveFrom, setBy: p.setBy?.name ?? null })),
    };
  });

  app.post('/price', ownerOnly, async (req, res) => {
    const { perCrate, perLooseEgg, effectiveFrom } = read(priceSchema, req.body);
    const now = new Date();
    if (effectiveFrom && effectiveFrom.getTime() < now.getTime() - 60_000) {
      throw new HttpError(422, 'A new price can\'t start in the past', 'effectiveFrom');
    }
    const price = await prisma.$transaction(async (tx) => {
      const before = await priceAt(now, tx);
      const created = await tx.price.create({ data: { perCrate, perLooseEgg, effectiveFrom: effectiveFrom ?? now, setById: req.staff.id } });
      await audit(tx, req, {
        action: 'Set the egg price', description: `KES ${perCrate} a tray, KES ${perLooseEgg} an egg`, entity: 'prices', entityId: created.id,
        before: before && { perCrate: before.perCrate, perLooseEgg: before.perLooseEgg }, after: { perCrate, perLooseEgg, effectiveFrom: created.effectiveFrom },
      });
      return created;
    });
    return res.status(201).send({ id: price.id });
  });

  app.get('/business', { config: { access: OWNER_MANAGER } }, async () => {
    const { name, phone, location, kraPin, till, vetName, vetPhone } = await prisma.businessDetails.findUniqueOrThrow({ where: { id: 1 } });
    return { name, phone, location, kraPin, till, vetName, vetPhone };
  });

  app.put('/business', ownerOnly, async (req) => {
    const input = read(businessSchema, req.body);
    await prisma.$transaction(async (tx) => {
      const { name, phone, location, kraPin, till, vetName, vetPhone } = await tx.businessDetails.findUniqueOrThrow({ where: { id: 1 } });
      await tx.businessDetails.update({ where: { id: 1 }, data: input });
      await audit(tx, req, { action: 'Changed business details', entity: 'business_details', entityId: '1', before: { name, phone, location, kraPin, till, vetName, vetPhone }, after: input });
    });
    return input;
  });

  app.get('/counting', { config: { access: OWNER_MANAGER } }, async () => {
    const changes = await prisma.countingMode.findMany({ orderBy: { fromDate: 'desc' }, include: { setBy: { select: { name: true } } } });
    const day = farmDay();
    const rows = changes.map((c) => ({ mode: c.mode, fromDate: c.fromDate.toISOString().slice(0, 10), setBy: c.setBy?.name ?? null }));
    return { current: rows.find((c) => c.fromDate <= day)?.mode ?? 'whole_farm', changes: rows };
  });

  app.post('/counting', ownerOnly, async (req, res) => {
    const { mode, fromDate } = read(countingModeSchema, req.body);
    // Days already counted keep the way they were counted.
    if (fromDate < farmDay()) throw new HttpError(422, 'Choose today or a later day. Past days stay as they were counted.', 'fromDate');
    const day = new Date(`${fromDate}T00:00:00Z`);
    await prisma.$transaction(async (tx) => {
      // One day is counted one way. The lock keeps a collection from slipping in meanwhile.
      await lockEggs(tx);
      if (await tx.collection.findFirst({ where: { movement: { voidedAt: null, happenedAt: { gte: dayStart(fromDate) } } } })) {
        throw new HttpError(409, 'Eggs were already recorded for that day. Choose the next day.', 'fromDate');
      }
      const data = { mode, setById: req.staff.id };
      await tx.countingMode.upsert({ where: { fromDate: day }, update: data, create: { ...data, fromDate: day } });
      await audit(tx, req, { action: 'Changed how eggs are counted', description: `${mode === 'per_group' ? 'Per group' : 'Whole farm'} from ${fromDate}`, entity: 'counting_modes', after: { mode, fromDate } });
    });
    return res.status(201).send({ mode, fromDate });
  });

  /** What is left to do before the farm can rely on the app. */
  app.get('/checklist', ownerOnly, async () => {
    const [price, business, team, eggs, demo] = await Promise.all([
      priceAt(),
      prisma.businessDetails.findUniqueOrThrow({ where: { id: 1 } }),
      prisma.staff.count({ where: { active: true, demo: false, role: { not: 'owner' } } }),
      prisma.eggMovement.count({ where: { type: 'count', demo: false, voidedAt: null } }),
      Promise.all([prisma.eggMovement.count({ where: { demo: true } }), prisma.staff.count({ where: { demo: true } }), prisma.flockGroup.count({ where: { demo: true } }), prisma.customer.count({ where: { demo: true } })]),
    ]);
    return { price: Boolean(price?.setById), business: Boolean(business.phone && business.location), team: team > 0, eggs: eggs > 0, demoData: demo.some((n) => n > 0) };
  });

  /**
   * The activity log, 100 at a time, newest first. `kind`: changes (the default), signins or all. `who`: one person's name.
   * `from`/`to`: farm days, both included; without them, all time. The first page also lists everyone in the log, for a filter.
   */
  app.get<{ Querystring: { find?: string; before?: string; kind?: string; who?: string; from?: string; to?: string } }>('/activity', ownerOnly, async (req) => {
    const { kind = 'changes', who } = req.query;
    const find = req.query.find?.trim();
    const before = req.query.before && !Number.isNaN(Date.parse(req.query.before)) ? new Date(req.query.before) : null;
    const days = req.query.from || req.query.to ? range(req.query, req.query.from || req.query.to!, req.query.to || farmDay()) : null;
    const has = { contains: find, mode: 'insensitive' } as const;
    const signIns = { OR: [{ action: { startsWith: 'Signed ' } }, { action: { in: SIGN_IN_ACTIONS } }] };
    const where = {
      AND: [
        before ? { createdAt: { lt: before } } : {},
        days ? { createdAt: { gte: dayStart(days.from), lt: dayStart(addDays(days.to, 1)) } } : {},
        find ? { OR: [{ userName: has }, { action: has }, { description: has }] } : {},
        who ? { userName: who } : {},
        kind === 'signins' ? signIns : kind === 'all' ? {} : { NOT: signIns },
      ],
    };
    const [events, people] = await Promise.all([
      prisma.auditEvent.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 }),
      before ? null : prisma.auditEvent.groupBy({ by: ['userName'], orderBy: { userName: 'asc' } }),
    ]);
    return {
      events: events.map((e) => ({ id: e.id, at: e.createdAt, who: e.userName, customer: Boolean(e.customerId), action: e.action, description: e.description, ip: e.ipAddress, entity: e.entity, details: e.details })),
      ...(people && { people: people.map((p) => p.userName) }),
    };
  });
}
