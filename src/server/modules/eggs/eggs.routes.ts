import type { EggMovement, Prisma } from '@prisma/client';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { eggValue, formatEggs, modeOn } from '@shared/eggs';
import { placeName } from '@shared/places';
import { collectionSchema, eggsOutSchema, giftAnswerSchema, storeCountSchema, voidEggsSchema } from '@shared/schemas';
import { addDays, dayStart, farmDay } from '@shared/time';
import { HttpError, read } from '@server/lib/http';
import { ANY_STAFF, OWNER_MANAGER } from '@server/middleware/access';
import { replay as replayFlock } from '@server/modules/flock/ledger';
import { priceAt } from '@server/modules/settings/prices';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { changeStock, lockEggs, replay, stockBefore } from './ledger';

type ById = { Params: { id: string } };
const anyStaff = { config: { access: ANY_STAFF } } as const;
const managers = { config: { access: OWNER_MANAGER } } as const;

const NAMES = { select: { name: true } } as const;
const DETAILS = {
  enteredBy: NAMES, voidedBy: NAMES, approvedBy: NAMES,
  collection: { include: { group: NAMES, place: true, collectedBy: NAMES } },
} satisfies Prisma.EggMovementInclude;
type Detailed = Prisma.EggMovementGetPayload<{ include: typeof DETAILS }>;

const ACTION: Record<EggMovement['type'], string> = {
  collected: 'a collection', broken: 'eggs broken in the store', gift: 'eggs given free', home_use: 'eggs used at home', count: 'a store count',
};

/** One line as staff see it. The value of a gift is money, so workers don't get it. */
function view(m: Detailed, req: FastifyRequest) {
  const c = m.collection;
  return {
    id: m.id, type: m.type, eggs: m.eggs, counted: m.counted, reason: m.reason, note: m.note, demo: m.demo,
    happenedAt: m.happenedAt, enteredAt: m.enteredAt, enteredBy: m.enteredBy?.name ?? 'Demo data',
    collection: c && { session: c.session, good: c.good, broken: c.broken, group: c.group?.name ?? null, place: c.place && placeName(c.place), collectedBy: c.collectedBy?.name ?? null },
    gift: m.type === 'gift' ? {
      recipient: m.recipient, approval: m.approval, approvedBy: m.approvedBy?.name ?? null, approvalNote: m.approvalNote,
      ...(req.staff.role !== 'worker' && { value: m.value }),
    } : null,
    overrideReason: m.overrideReason,
    voided: m.voidedAt ? { at: m.voidedAt, by: m.voidedBy?.name, reason: m.voidReason } : null,
  };
}

async function countingChanges(tx: Prisma.TransactionClient) {
  const changes = await tx.countingMode.findMany({ orderBy: { fromDate: 'asc' } });
  return changes.map((c) => ({ mode: c.mode, fromDate: c.fromDate.toISOString().slice(0, 10) }));
}

/**
 * The entry that already has this id, if the phone is sending it again because it didn't hear back.
 * The same id with other contents is a mistake worth explaining, never silently ignored.
 */
async function alreadySaved(tx: Prisma.TransactionClient, req: FastifyRequest, id: string, expected: object) {
  const sent = await tx.eggMovement.findUnique({ where: { id }, include: { collection: true } });
  if (!sent) return false;
  const saved: Record<string, unknown> = { ...sent.collection, ...sent };
  const same = sent.enteredById === req.staff.id && Object.entries(expected).every(([k, v]) => String(saved[k] ?? '') === String(v ?? ''));
  if (!same) throw new HttpError(409, 'Your first try was already saved with different details. Check the egg record before entering it again.');
  return true;
}

function ownerOverride(req: FastifyRequest, reason: string | null) {
  if (reason && req.staff.role !== 'owner') throw new HttpError(403, 'Only the owner can let the stock go below zero');
  return Boolean(reason);
}

export default async function eggRoutes(app: FastifyInstance) {
  /** What the first page and the forms need: stock now, today's collections, how eggs are counted. */
  app.get('/', anyStaff, async (req) => {
    const day = farmDay();
    const [stock, today, counted, modes, groups, collectors, waiting] = await Promise.all([
      stockBefore(prisma),
      prisma.eggMovement.findMany({ where: { type: 'collected', voidedAt: null, happenedAt: { gte: dayStart(day) } }, include: DETAILS, orderBy: { happenedAt: 'asc' } }),
      prisma.eggMovement.findFirst({ where: { type: 'count', voidedAt: null }, orderBy: { happenedAt: 'desc' }, include: { enteredBy: NAMES } }),
      countingChanges(prisma),
      prisma.flockGroup.findMany({ where: { active: true }, include: { events: { where: { voidedAt: null } } } }),
      prisma.staff.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      req.staff.role === 'worker' ? [] : prisma.eggMovement.findMany({ where: { type: 'gift', approval: 'pending', voidedAt: null }, include: DETAILS, orderBy: { happenedAt: 'asc' } }),
    ]);
    const layingBirds = groups.flatMap((g) => [...replayFlock(g.events).values()]).reduce((n, p) => n + (p.laying === 'laying' ? p.birds : 0), 0);
    return {
      day, stock, modes, collectors, layingBirds,
      collections: today.map((m) => view(m, req)),
      lastCount: counted && { at: counted.happenedAt, by: counted.enteredBy?.name ?? 'Demo data' },
      giftsWaiting: waiting.map((m) => view(m, req)),
    };
  });

  /** One day of the record: what it opened with, every line, and what it closed with. */
  app.get<{ Params: { day: string } }>('/days/:day', anyStaff, async (req) => {
    const { day } = req.params;
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(Date.parse(day))) throw new HttpError(422, 'Choose a day', 'day');
    const from = dayStart(day);
    const to = dayStart(addDays(day, 1));
    const [opening, all, firstCount] = await Promise.all([
      stockBefore(prisma, from),
      prisma.eggMovement.findMany({ where: { happenedAt: { gte: from, lt: to } }, include: DETAILS, orderBy: [{ happenedAt: 'asc' }, { enteredAt: 'asc' }, { id: 'asc' }] }),
      prisma.eggMovement.findFirst({ where: { type: 'count', voidedAt: null }, orderBy: [{ happenedAt: 'asc' }, { enteredAt: 'asc' }, { id: 'asc' }], select: { id: true } }),
    ]);
    const steps = replay(all.filter((m) => !m.voidedAt), opening);
    const byId = new Map(steps.map((s) => [s.line.id, s]));
    const sum = (type: EggMovement['type']) => steps.reduce((n, s) => n + (s.line.type === type ? s.line.eggs ?? 0 : 0), 0);
    const differences = steps.filter((s) => s.difference !== null);
    return {
      day, opening,
      collected: sum('collected'),
      brokenAtCollection: steps.reduce((n, s) => n + (s.line.collection?.broken ?? 0), 0),
      broken: -sum('broken'), gifts: -sum('gift'), homeUse: -sum('home_use'),
      // The very first count is where the record starts, not a mistake somebody made.
      openingStock: differences.reduce((n, s) => n + (s.line.id === firstCount?.id ? s.difference! : 0), 0),
      difference: differences.reduce((n, s) => n + (s.line.id === firstCount?.id ? 0 : s.difference!), 0),
      closing: steps.at(-1)?.balance ?? opening,
      entries: all.map((m) => ({ ...view(m, req), balance: byId.get(m.id)?.balance ?? null, difference: byId.get(m.id)?.difference ?? null, isOpening: m.id === firstCount?.id })).reverse(),
    };
  });

  app.post('/collections', anyStaff, async (req, res) => {
    const { id, happenedAt, note, ...round } = read(collectionSchema, req.body);
    const repeated = await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      const collectedById = round.collectedById ?? req.staff.id;
      if (await alreadySaved(tx, req, id, { ...round, collectedById, happenedAt, note })) return true;

      const mode = modeOn(farmDay(happenedAt), await countingChanges(tx));
      if (mode === 'whole_farm' && (round.groupId || round.placeId)) throw new HttpError(422, 'Eggs were counted for the whole farm on that day', 'groupId');
      if (mode === 'per_group' && !round.groupId) throw new HttpError(422, 'Choose which group laid these eggs', 'groupId');
      const [group, place, collector] = await Promise.all([
        round.groupId ? tx.flockGroup.findUnique({ where: { id: round.groupId } }) : null,
        round.placeId ? tx.place.findUnique({ where: { id: round.placeId } }) : null,
        tx.staff.findUnique({ where: { id: collectedById } }),
      ]);
      if (round.groupId && !group) throw new HttpError(422, 'That group was not found', 'groupId');
      if (round.placeId && !place) throw new HttpError(422, 'That place was not found', 'placeId');
      if (!collector) throw new HttpError(422, 'That person was not found', 'collectedById');

      await tx.eggMovement.create({
        data: { id, type: 'collected', eggs: round.good, happenedAt, note, enteredById: req.staff.id, collection: { create: { ...round, collectedById } } },
      });
      await audit(tx, req, {
        action: 'Recorded a collection', description: `${formatEggs(round.good)} in the ${round.session}${group ? `, ${group.name}` : ''}${round.broken ? `, ${round.broken} broken` : ''}`,
        entity: 'egg_movements', entityId: id, after: { ...round, collectedById, happenedAt, note },
      });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id, stock: await stockBefore(prisma) });
  });

  /** Eggs that leave the store without being sold. */
  app.post('/out', anyStaff, async (req, res) => {
    const { id, type, eggs, reason, note, happenedAt, override, ...rest } = read(eggsOutSchema, req.body);
    const recipient = 'recipient' in rest ? rest.recipient : null;
    const allowed = ownerOverride(req, override);
    const repeated = await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      if (await alreadySaved(tx, req, id, { type, eggs: -eggs, reason, note, happenedAt, recipient })) return true;

      // The price of the moment is copied, so a later price never changes what a gift was worth.
      const price = type === 'gift' ? await priceAt(happenedAt, tx) : null;
      const gift = type === 'gift' && {
        recipient,
        value: price && eggValue(eggs, price),
        ...(req.staff.role === 'worker' ? { approval: 'pending' as const } : { approval: 'approved' as const, approvedById: req.staff.id, approvedAt: new Date() }),
      };
      await changeStock(tx, happenedAt, allowed, () =>
        tx.eggMovement.create({ data: { id, type, eggs: -eggs, reason, note, happenedAt, overrideReason: override, enteredById: req.staff.id, ...gift } }));
      await audit(tx, req, {
        action: `Recorded ${ACTION[type]}`, description: `${formatEggs(eggs)}${recipient ? ` to ${recipient}` : ''}: ${reason}${override ? `. Below zero allowed: ${override}` : ''}`,
        entity: 'egg_movements', entityId: id, after: { type, eggs, reason, note, happenedAt, override, ...gift },
      });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id, stock: await stockBefore(prisma) });
  });

  /** What is really in the store. The difference has to be explained, except the first time, when the record starts. */
  app.post('/counts', managers, async (req, res) => {
    const { id, counted, note, happenedAt } = read(storeCountSchema, req.body);
    const result = await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      if (await alreadySaved(tx, req, id, { type: 'count', counted, note, happenedAt })) return { repeated: true };
      const first = !(await tx.eggMovement.findFirst({ where: { type: 'count', voidedAt: null, happenedAt: { lte: happenedAt } } }));
      // Lines of the very same moment were entered before this one, so they come first.
      const expected = await stockBefore(tx, new Date(happenedAt.getTime() + 1));
      const difference = counted - expected;
      if (difference !== 0 && !first && !note) {
        throw new HttpError(422, `That is ${formatEggs(Math.abs(difference))} ${difference > 0 ? 'more' : 'fewer'} than the record. Say what you think happened.`, 'note');
      }
      // A count in the past can leave too few eggs for what left later.
      await changeStock(tx, happenedAt, false, () => tx.eggMovement.create({ data: { id, type: 'count', counted, note, happenedAt, enteredById: req.staff.id } }));
      await audit(tx, req, {
        action: 'Counted the store', description: `${formatEggs(counted)}, the record said ${formatEggs(expected)}`, entity: 'egg_movements', entityId: id, after: { counted, expected, note, happenedAt },
      });
      return { repeated: false };
    });
    return res.status(result.repeated ? 200 : 201).send({ id, stock: await stockBefore(prisma) });
  });

  /** Yes or no to a gift a worker recorded. The eggs are gone either way; if they aren't, cancel the entry instead. */
  app.post<ById>('/:id/approval', managers, async (req) => {
    const { approved, note } = read(giftAnswerSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.eggMovement.updateMany({
        where: { id, type: 'gift', approval: 'pending', voidedAt: null },
        data: { approval: approved ? 'approved' : 'declined', approvedById: req.staff.id, approvedAt: new Date(), approvalNote: note },
      });
      if (!count) throw new HttpError(409, 'Someone has already answered this');
      const gift = await tx.eggMovement.findUniqueOrThrow({ where: { id } });
      await audit(tx, req, { action: approved ? 'Approved a gift' : 'Did not approve a gift', description: `${formatEggs(-gift.eggs!)} to ${gift.recipient}${note ? `: ${note}` : ''}`, entity: 'egg_movements', entityId: id });
    });
    return { id };
  });

  app.post<ById>('/:id/void', managers, async (req) => {
    const { reason, override } = read(voidEggsSchema, req.body);
    const allowed = ownerOverride(req, override);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      const found = await tx.eggMovement.findUnique({ where: { id }, include: { collection: true } });
      if (!found) throw new HttpError(404, 'That entry was not found');
      if (found.voidedAt) throw new HttpError(409, 'This entry was already cancelled');
      await changeStock(tx, found.happenedAt, allowed, () =>
        tx.eggMovement.update({ where: { id }, data: { voidedAt: new Date(), voidedById: req.staff.id, voidReason: reason, ...(override && { overrideReason: override }) } }));
      await audit(tx, req, { action: `Cancelled ${ACTION[found.type]}`, description: `${formatEggs(Math.abs(found.eggs ?? found.counted!))}: ${reason}${override ? `. Below zero allowed: ${override}` : ''}`, entity: 'egg_movements', entityId: id, before: found });
    });
    return { id };
  });
}
