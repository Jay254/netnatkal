import type { ItemMovement, Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { itemMovementSchema, itemSchema, reasonSchema } from '@shared/schemas';
import { addDays, dayStart, farmDay } from '@shared/time';
import { HttpError, isTaken, read } from '@server/lib/http';
import { ANY_STAFF, OWNER_MANAGER } from '@server/middleware/access';
import { replay } from '@server/modules/eggs/ledger';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';

type Tx = Prisma.TransactionClient;
type ById = { Params: { id: string } };
const managers = { config: { access: OWNER_MANAGER } } as const;
const NAMES = { select: { name: true } } as const;
const DID: Record<ItemMovement['type'], string> = { received: 'Received', used: 'Used', wasted: 'Threw away', count: 'Counted' };

export const lockStores = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('stores'))`;

/** Every live movement of one item with the stock after it: the same rules as the egg record. */
type Line = Pick<ItemMovement, 'id' | 'type' | 'quantity' | 'counted' | 'happenedAt'>;
const steps = (lines: Line[]) => replay(lines.map((l) => ({ id: l.id, type: l.type === 'count' ? 'count' as const : 'collected' as const, eggs: l.quantity, counted: l.counted })));
const ORDER = [{ happenedAt: 'asc' }, { enteredAt: 'asc' }, { id: 'asc' }] satisfies Prisma.ItemMovementOrderByWithRelationInput[];

/** Makes a change to one item's record and refuses it when that leaves less than nothing at any moment. */
export async function changeItem<T>(tx: Tx, itemId: string, change: () => Promise<T>): Promise<T> {
  const load = () => tx.itemMovement.findMany({ where: { itemId, voidedAt: null }, orderBy: ORDER });
  const lowest = (lines: Line[]) => Math.min(0, ...steps(lines).map((s) => s.balance));
  const before = lowest(await load());
  const result = await change();
  if (lowest(await load()) < before) {
    const item = await tx.item.findUniqueOrThrow({ where: { id: itemId } });
    throw new HttpError(409, `The record doesn't have that much ${item.name}. Count what is there first.`, 'quantity');
  }
  return result;
}

export default async function storeRoutes(app: FastifyInstance) {
  app.get('/', { config: { access: ANY_STAFF } }, async () => {
    const weekAgo = dayStart(addDays(farmDay(), -7));
    const [items, latest, groups] = await Promise.all([
      prisma.item.findMany({ orderBy: [{ kind: 'asc' }, { name: 'asc' }], include: { movements: { where: { voidedAt: null }, orderBy: ORDER } } }),
      prisma.itemMovement.findMany({ orderBy: [{ happenedAt: 'desc' }, { enteredAt: 'desc' }], take: 40, include: { item: { select: { name: true, unit: true } }, group: NAMES, enteredBy: NAMES, voidedBy: NAMES } }),
      prisma.flockGroup.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    ]);
    return {
      groups,
      items: items.map(({ movements, ...i }) => {
        const stock = steps(movements).at(-1)?.balance ?? 0;
        const usedInWeek = -movements.reduce((n, m) => n + (m.type === 'used' && m.happenedAt >= weekAgo ? m.quantity! : 0), 0);
        const first = movements.find((m) => m.type === 'used');
        // Only from a full week of use; before that the figure would mislead.
        const daysLeft = usedInWeek > 0 && first && first.happenedAt <= weekAgo ? Math.floor((stock * 7) / usedInWeek) : null;
        return { id: i.id, name: i.name, kind: i.kind, unit: i.unit, lowAt: i.lowAt, active: i.active, demo: i.demo, stock, usedInWeek, daysLeft, low: i.active && i.lowAt !== null && stock <= i.lowAt };
      }),
      latest: latest.map((m) => ({
        id: m.id, type: m.type, item: m.item.name, unit: m.item.unit, quantity: m.quantity, counted: m.counted, group: m.group?.name ?? null, note: m.note, demo: m.demo,
        happenedAt: m.happenedAt, enteredBy: m.enteredBy?.name ?? 'Demo data', fromPurchase: Boolean(m.purchaseId),
        voided: m.voidedAt ? { by: m.voidedBy?.name ?? null, reason: m.voidReason } : null,
      })),
    };
  });

  const nameTaken = (err: unknown): never => {
    if (isTaken(err, 'name')) throw new HttpError(409, 'There is already something with that name', 'name');
    throw err;
  };
  app.post('/items', managers, async (req, res) => {
    const input = read(itemSchema, req.body);
    const item = await prisma.$transaction(async (tx) => {
      const created = await tx.item.create({ data: input });
      await audit(tx, req, { action: 'Added to the stores list', description: input.name, entity: 'items', entityId: created.id, after: input });
      return created;
    }).catch(nameTaken);
    return res.status(201).send({ id: item.id });
  });

  app.put<ById>('/items/:id', managers, async (req) => {
    const input = read(itemSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const before = await tx.item.findUnique({ where: { id }, include: { _count: { select: { movements: true } } } });
      if (!before) throw new HttpError(404, 'That was not found');
      if (before.unit !== input.unit && before._count.movements) throw new HttpError(409, `This is already recorded in ${before.unit}. Add a new one to count it another way.`, 'unit');
      await tx.item.update({ where: { id }, data: input });
      await audit(tx, req, { action: 'Changed the stores list', description: input.name, entity: 'items', entityId: id, before, after: input });
    }).catch(nameTaken);
    return { id };
  });

  app.post('/movements', { config: { access: ANY_STAFF } }, async (req, res) => {
    const input = read(itemMovementSchema, req.body);
    if (req.staff.role === 'worker' && (input.type === 'received' || input.type === 'count')) throw new HttpError(403, 'Ask the owner or manager to record this');
    const { id, itemId, type, happenedAt, note } = input;
    const quantity = input.type === 'count' ? null : input.type === 'received' ? input.quantity : -input.quantity;
    const counted = input.type === 'count' ? input.counted : null;
    const groupId = input.type === 'used' ? input.groupId : null;
    const repeated = await prisma.$transaction(async (tx) => {
      await lockStores(tx);
      const sent = await tx.itemMovement.findUnique({ where: { id } });
      if (sent) {
        if (sent.enteredById !== req.staff.id || sent.itemId !== itemId || sent.quantity !== quantity || sent.counted !== counted) throw new HttpError(409, 'Your first try was already saved with different details. Check the list before entering it again.');
        return true;
      }
      const item = await tx.item.findUnique({ where: { id: itemId } });
      if (!item?.active) throw new HttpError(422, 'That was not found in the stores', 'itemId');
      if (groupId && !(await tx.flockGroup.findUnique({ where: { id: groupId } }))) throw new HttpError(422, 'That group was not found', 'groupId');
      await changeItem(tx, itemId, () => tx.itemMovement.create({ data: { id, itemId, type, quantity, counted, groupId, note, happenedAt, enteredById: req.staff.id } }));
      await audit(tx, req, { action: `${DID[type]} supplies`, description: `${Math.abs(quantity ?? counted!).toLocaleString('en-KE')} ${item.unit}, ${item.name}${note ? `: ${note}` : ''}`, entity: 'item_movements', entityId: id, after: input });
      return false;
    });
    return res.status(repeated ? 200 : 201).send({ id });
  });

  app.post<ById>('/movements/:id/void', managers, async (req) => {
    const { reason } = read(reasonSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockStores(tx);
      const found = await tx.itemMovement.findUnique({ where: { id }, include: { item: true } });
      if (!found) throw new HttpError(404, 'That entry was not found');
      if (found.voidedAt) throw new HttpError(409, 'This entry was already cancelled');
      if (found.purchaseId) throw new HttpError(409, 'This came in with an order. Record a count or something thrown away instead.');
      await changeItem(tx, found.itemId, () => tx.itemMovement.update({ where: { id }, data: { voidedAt: new Date(), voidedById: req.staff.id, voidReason: reason } }));
      await audit(tx, req, { action: 'Cancelled a stores entry', description: `${found.item.name}: ${reason}`, entity: 'item_movements', entityId: id, before: { ...found, item: undefined } });
    });
    return { id };
  });
}
