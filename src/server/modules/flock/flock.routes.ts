import type { FlockEvent, Place, Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { editPlaceSchema, flockEventSchema, groupSchema, newPlacesSchema, reasonSchema } from '@shared/schemas';
import { placeName } from '@shared/places';
import { HttpError, isTaken, read } from '@server/lib/http';
import { ANY_STAFF, OWNER_MANAGER } from '@server/middleware/access';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { replay } from './ledger';

type ById = { Params: { id: string } };
const anyStaff = { config: { access: ANY_STAFF } } as const;
const managers = { config: { access: OWNER_MANAGER } } as const;

const placeOrder: Prisma.PlaceOrderByWithRelationInput[] = [{ house: 'asc' }, { side: 'asc' }, { row: 'asc' }];
const placeView = (p: Place) => ({ id: p.id, kind: p.kind, house: p.house, side: p.side, row: p.row, active: p.active, name: placeName(p) });

/** One at a time per group, so two phones can't both take the last birds. */
async function lockGroup(tx: Prisma.TransactionClient, id: string) {
  await tx.$executeRaw`SELECT 1 FROM flock_groups WHERE id = ${id} FOR UPDATE`;
  const group = await tx.flockGroup.findUnique({ where: { id } });
  if (!group) throw new HttpError(404, 'That group was not found');
  return group;
}

export default async function flockRoutes(app: FastifyInstance) {
  app.get('/', anyStaff, async () => {
    const [groups, places] = await Promise.all([
      prisma.flockGroup.findMany({ where: { active: true }, orderBy: { name: 'asc' }, include: { events: { where: { voidedAt: null } } } }),
      prisma.place.findMany({ orderBy: placeOrder }),
    ]);
    const view = groups.map(({ events, ...group }) => {
      const state = replay(events);
      const rows = places.flatMap((p) => {
        const s = state.get(p.id);
        return s && (s.birds > 0 || s.countedAt) ? [{ ...placeView(p), ...s }] : [];
      });
      const birds = rows.reduce((n, r) => n + r.birds, 0);
      return {
        id: group.id, name: group.name, note: group.note, demo: group.demo, birds,
        laying: rows.reduce((n, r) => n + (r.laying === 'laying' ? r.birds : 0), 0),
        provisional: rows.some((r) => r.provisional),
        places: rows,
      };
    });
    return { groups: view, places: places.map(placeView) };
  });

  app.get<ById>('/groups/:id/history', anyStaff, async (req) => {
    const events = await prisma.flockEvent.findMany({
      where: { groupId: req.params.id },
      include: { place: true, toPlace: true, enteredBy: { select: { name: true } }, voidedBy: { select: { name: true } } },
      orderBy: [{ happenedAt: 'desc' }, { enteredAt: 'desc' }],
      take: 200,
    });
    return {
      events: events.map((e) => ({
        id: e.id, type: e.type, birds: e.birds, provisional: e.provisional, laying: e.laying, note: e.note,
        place: placeName(e.place), toPlace: e.toPlace && placeName(e.toPlace),
        happenedAt: e.happenedAt, enteredAt: e.enteredAt, enteredBy: e.enteredBy?.name ?? 'Demo data',
        voided: e.voidedAt ? { at: e.voidedAt, by: e.voidedBy?.name, reason: e.voidReason } : null,
      })),
    };
  });

  const nameTaken = (err: unknown): never => {
    if (isTaken(err, 'name')) throw new HttpError(409, 'Another group already has this name', 'name');
    throw err;
  };

  app.post('/groups', managers, async (req, res) => {
    const input = read(groupSchema, req.body);
    const group = await prisma.$transaction(async (tx) => {
      const created = await tx.flockGroup.create({ data: input });
      await audit(tx, req, { action: 'Added flock group', description: created.name, entity: 'flock_groups', entityId: created.id, after: input });
      return created;
    }).catch(nameTaken);
    return res.status(201).send({ id: group.id });
  });

  app.put<ById>('/groups/:id', managers, async (req) => {
    const input = read(groupSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const before = await lockGroup(tx, id);
      await tx.flockGroup.update({ where: { id }, data: input });
      await audit(tx, req, { action: 'Changed flock group', description: input.name, entity: 'flock_groups', entityId: id, before: { name: before.name, note: before.note }, after: input });
    }).catch(nameTaken);
    return { id };
  });

  app.post('/places', managers, async (req, res) => {
    const input = read(newPlacesSchema, req.body);
    const rows: Prisma.PlaceCreateManyInput[] =
      input.kind === 'floor_pen'
        ? [{ kind: 'floor_pen', house: input.house }]
        : (input.sides === 'both' ? (['left', 'right'] as const) : [null]).flatMap((side) =>
            Array.from({ length: input.rows }, (_, i) => ({ kind: 'cage_row' as const, house: input.house, side, row: i + 1 })));
    const places = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('places'))`;
      if (await tx.place.findFirst({ where: { house: { equals: input.house, mode: 'insensitive' } } })) {
        throw new HttpError(409, 'There is already a place with this name', 'house');
      }
      const created = await tx.place.createManyAndReturn({ data: rows });
      await audit(tx, req, { action: 'Added places for birds', description: `${input.house} (${created.length})`, entity: 'places', after: input });
      return created;
    });
    return res.status(201).send({ places: places.map(placeView) });
  });

  /** Places are never deleted, because the history points at them. One that isn't used any more is hidden. */
  app.put<ById>('/places/:id', managers, async (req) => {
    const { active } = read(editPlaceSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const place = await tx.place.findUnique({ where: { id } });
      if (!place) throw new HttpError(404, 'That place was not found');
      if (!active) {
        const groups = await tx.flockGroup.findMany({ include: { events: { where: { voidedAt: null } } } });
        if (groups.some((g) => (replay(g.events).get(id)?.birds ?? 0) > 0)) throw new HttpError(409, 'There are still birds here. Move them first.');
      }
      await tx.place.update({ where: { id }, data: { active } });
      await audit(tx, req, { action: active ? 'Brought back a place' : 'Hid a place', description: placeName(place), entity: 'places', entityId: id });
    });
    return { id };
  });

  app.post('/events', anyStaff, async (req, res) => {
    const input = read(flockEventSchema, req.body);
    if (req.staff.role === 'worker' && input.type !== 'death') throw new HttpError(403, 'Only the owner or manager can record this');

    const result = await prisma.$transaction(async (tx) => {
      const group = await lockGroup(tx, input.groupId);
      const sent = await tx.flockEvent.findUnique({ where: { id: input.id } });
      if (sent) {
        // The phone didn't hear back the first time and sent it again.
        const same = sent.enteredById === req.staff.id && Object.entries(input).every(([k, v]) => String(sent[k as keyof FlockEvent] ?? '') === String(v ?? ''));
        if (!same) throw new HttpError(409, 'Your first try was already saved with different details. Check the history before entering it again.');
        return { event: sent, repeated: true };
      }
      if (input.type === 'move' && input.toPlaceId === input.placeId) throw new HttpError(422, 'Choose a different place to move them to', 'toPlaceId');
      const ids = input.type === 'move' ? [input.placeId, input.toPlaceId] : [input.placeId];
      const places = await tx.place.findMany({ where: { id: { in: ids } } });
      if (places.length !== ids.length) throw new HttpError(404, 'That place was not found');

      const event = await tx.flockEvent.create({ data: { ...input, enteredById: req.staff.id } });
      await checkHistory(tx, group.id);
      const place = places.find((p) => p.id === input.placeId)!;
      await audit(tx, req, { action: `Recorded ${ACTION[event.type]}`, description: `${group.name}, ${placeName(place)}${event.birds === null ? '' : `: ${event.birds}`}`, entity: 'flock_events', entityId: event.id, after: input });
      return { event, repeated: false };
    });
    return res.status(result.repeated ? 200 : 201).send({ id: result.event.id });
  });

  app.post<ById>('/events/:id/void', managers, async (req) => {
    const { reason } = read(reasonSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const found = await tx.flockEvent.findUnique({ where: { id } });
      if (!found) throw new HttpError(404, 'That entry was not found');
      await lockGroup(tx, found.groupId);
      const { count } = await tx.flockEvent.updateMany({
        where: { id, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: req.staff.id, voidReason: reason },
      });
      if (!count) throw new HttpError(409, 'This entry was already cancelled');
      await checkHistory(tx, found.groupId, 'Later entries depend on this one. Record a new head count instead.');
      await audit(tx, req, { action: `Cancelled ${ACTION[found.type]}`, description: reason, entity: 'flock_events', entityId: id, before: found });
    });
    return { id };
  });
}

const ACTION: Record<FlockEvent['type'], string> = {
  count: 'a head count', arrival: 'birds arriving', move: 'birds moving', death: 'deaths', cull: 'culled birds', status: 'a laying change',
};

/** Refuses a change that would leave fewer than zero birds anywhere, at any point in the history. */
async function checkHistory(tx: Prisma.TransactionClient, groupId: string, message?: string) {
  const events = await tx.flockEvent.findMany({ where: { groupId, voidedAt: null } });
  try {
    replay(events);
  } catch (err) {
    throw message ? new HttpError(409, message) : err;
  }
}
