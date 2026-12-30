import type { FlockBatch, HealthProduct, HealthRule, Prisma, Treatment } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { formatEggs } from '@shared/eggs';
import { dueOf, ruleFor, warnings, withdrawalEnd, type Given } from '@shared/health';
import { approveProductSchema, batchSchema, productSchema, reasonSchema, remindersSchema, setWithdrawalSchema, treatmentSchema } from '@shared/schemas';
import { farmDay } from '@shared/time';
import { HttpError, isTaken, read } from '@server/lib/http';
import { ANY_STAFF, OWNER, OWNER_MANAGER } from '@server/middleware/access';
import { heldEggs, lockEggs } from '@server/modules/eggs/ledger';
import { replay } from '@server/modules/flock/ledger';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { holdCollected, holdsAt } from './withdrawal';

type ById = { Params: { id: string } };
type Tx = Prisma.TransactionClient;
const anyStaff = { config: { access: ANY_STAFF } } as const;
const managers = { config: { access: OWNER_MANAGER } } as const;
const ownerOnly = { config: { access: OWNER } } as const;
const NAMES = { select: { name: true } } as const;
const PHOTO_BYTES = 800_000;

const day = (at: Date | null) => at && at.toISOString().slice(0, 10);
const date = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`) : null);
const datesOf = (b: FlockBatch) => ({ hatchedOn: day(b.hatchedOn), remindersFrom: day(b.remindersFrom) });
const ruleView = ({ id, ageDays, repeatDays, note }: HealthRule) => ({ id, ageDays, repeatDays, note });
const givenOf = (t: Pick<Treatment, 'ruleId' | 'happenedAt'>): Given => ({ ruleId: t.ruleId, day: farmDay(t.happenedAt) });

const productView = ({ rules, approvedBy, ...p }: HealthProduct & { rules: HealthRule[]; approvedBy: { name: string } | null }) => ({
  id: p.id, name: p.name, kind: p.kind, description: p.description, protects: p.protects, method: p.method, dose: p.dose, storage: p.storage, precautions: p.precautions,
  withdrawalDays: p.withdrawalDays, source: p.source, photoId: p.photoId, active: p.active, rules: rules.map(ruleView),
  approved: p.approvedAt ? { at: p.approvedAt, by: approvedBy?.name ?? null, vetName: p.vetName!, vetDate: day(p.vetDate)! } : null,
});

/** What the vet hasn't been asked about, or the label doesn't say yet. */
function missingFor(p: HealthProduct) {
  const need: [unknown, string][] = [[p.photoId, 'a photo of the packaging'], [p.protects, 'what it is for'], [p.method, 'how it is given'], [p.dose, 'the dose'], [p.withdrawalDays, 'the egg withdrawal days'], [p.source, 'where the information comes from']];
  return need.filter(([value]) => value === null).map(([, what]) => what);
}

async function checkPhoto(tx: Tx, id: string | null) {
  if (id && !(await tx.photo.count({ where: { id } }))) throw new HttpError(422, 'That photo was not found. Take it again.', 'photoId');
}

export default async function healthRoutes(app: FastifyInstance) {
  app.addContentTypeParser('image/jpeg', { parseAs: 'buffer', bodyLimit: PHOTO_BYTES }, (_req, body, done) => done(null, body));

  /** Everything the Health page and the reminders need. No money here, so workers get the same. */
  app.get('/', anyStaff, async () => {
    const today = farmDay();
    const [batches, products, treatments, business, held, holds, groups, staff] = await Promise.all([
      prisma.flockBatch.findMany({ include: { group: NAMES }, orderBy: [{ active: 'desc' }, { group: { name: 'asc' } }, { name: 'asc' }] }),
      prisma.healthProduct.findMany({ include: { rules: { where: { active: true }, orderBy: [{ ageDays: 'asc' }, { repeatDays: 'asc' }] }, approvedBy: NAMES }, orderBy: [{ active: 'desc' }, { name: 'asc' }] }),
      prisma.treatment.findMany({ include: { product: NAMES, batch: { include: { group: NAMES } }, enteredBy: NAMES, givenBy: NAMES, voidedBy: NAMES }, orderBy: [{ happenedAt: 'desc' }, { enteredAt: 'desc' }] }),
      prisma.businessDetails.findUniqueOrThrow({ where: { id: 1 } }),
      heldEggs(prisma), holdsAt(prisma, new Date()),
      prisma.flockGroup.findMany({ where: { active: true }, orderBy: { name: 'asc' }, include: { events: { where: { voidedAt: null } } } }),
      prisma.staff.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    ]);
    const standing = treatments.filter((t) => !t.voidedAt);
    const due = batches.filter((b) => b.active).flatMap((b) => products.filter((p) => p.active && p.approvedAt).flatMap((p) => {
      const given = standing.filter((t) => t.batchId === b.id && t.productId === p.id).map(givenOf);
      return p.rules.map((r) => ({ productId: p.id, batchId: b.id, ruleId: r.id, note: r.note, ...dueOf(r, datesOf(b), given, today) }));
    }));
    return {
      today, held, holds, staff, vet: { name: business.vetName, phone: business.vetPhone },
      groups: groups.map(({ id, name, events }) => ({ id, name, birds: [...replay(events).values()].reduce((n, p) => n + p.birds, 0) })),
      batches: batches.map((b) => ({ id: b.id, name: b.name, groupId: b.groupId, group: b.group.name, hatchGuess: b.hatchGuess, arrivedOn: day(b.arrivedOn), source: b.source, note: b.note, active: b.active, ...datesOf(b) })),
      products: products.map((p) => ({ ...productView(p), missing: missingFor(p) })),
      due: due.sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9')),
      treatments: treatments.slice(0, 200).map((t) => ({
        id: t.id, productId: t.productId, product: t.product.name, batchId: t.batchId, batch: t.batch.name, group: t.batch.group.name, ruleId: t.ruleId, birds: t.birds, dose: t.dose, method: t.method,
        lotNumber: t.lotNumber, expiresOn: day(t.expiresOn), withdrawalDays: t.withdrawalDays, heldUntil: withdrawalEnd(t.happenedAt, t.withdrawalDays), eggsApart: t.eggsApart,
        overrideReason: t.overrideReason, note: t.note, photoId: t.photoId, happenedAt: t.happenedAt, enteredAt: t.enteredAt, enteredBy: t.enteredBy.name, givenBy: (t.givenBy ?? t.enteredBy).name,
        voided: t.voidedAt ? { by: t.voidedBy?.name ?? null, reason: t.voidReason } : null,
      })),
    };
  });

  // ── Photos: the phone makes them small before sending ──
  app.post('/photos', { config: { access: ANY_STAFF }, bodyLimit: PHOTO_BYTES }, async (req, res) => {
    const data = req.body;
    if (!Buffer.isBuffer(data) || data.length < 100 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new HttpError(422, 'That is not a photo we can use', 'photoId');
    const { id } = await prisma.photo.create({ data: { data: new Uint8Array(data) }, select: { id: true } });
    return res.status(201).send({ id });
  });

  app.get<ById>('/photos/:id', anyStaff, async (req, res) => {
    const photo = await prisma.photo.findUnique({ where: { id: req.params.id } });
    if (!photo) throw new HttpError(404, 'That photo was not found');
    // A photo never changes: another one gets another id.
    return res.type('image/jpeg').header('Cache-Control', 'private, max-age=604800, immutable').header('X-Content-Type-Options', 'nosniff').send(Buffer.from(photo.data));
  });

  // ── Batches ──
  app.post('/batches', managers, async (req, res) => {
    const input = read(batchSchema, req.body);
    const { id } = await prisma.$transaction(async (tx) => {
      const group = await tx.flockGroup.findUnique({ where: { id: input.groupId } });
      if (!group) throw new HttpError(422, 'That group was not found', 'groupId');
      const created = await tx.flockBatch.create({ data: { ...input, hatchedOn: date(input.hatchedOn), arrivedOn: date(input.arrivedOn) } });
      await audit(tx, req, { action: 'Added a flock batch', description: `${input.name}, ${group.name}`, entity: 'flock_batches', entityId: created.id, after: input });
      return created;
    });
    return res.status(201).send({ id });
  });

  app.put<ById>('/batches/:id', managers, async (req) => {
    const input = read(batchSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      const before = await tx.flockBatch.findUnique({ where: { id }, include: { treatments: { where: { voidedAt: null }, take: 1 } } });
      if (!before) throw new HttpError(404, 'That batch was not found');
      if (before.groupId !== input.groupId) {
        if (!(await tx.flockGroup.count({ where: { id: input.groupId } }))) throw new HttpError(422, 'That group was not found', 'groupId');
        // Its eggs may be held because of the group it was in.
        if (before.treatments.length) throw new HttpError(409, 'This batch already has records in its group. Add a new batch for the other group.', 'groupId');
      }
      await tx.flockBatch.update({ where: { id }, data: { ...input, hatchedOn: date(input.hatchedOn), arrivedOn: date(input.arrivedOn) } });
      await audit(tx, req, { action: 'Changed a flock batch', description: input.name, entity: 'flock_batches', entityId: id, before, after: input });
    });
    return { id };
  });

  app.put<ById>('/batches/:id/reminders', ownerOnly, async (req) => {
    const { from } = read(remindersSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      const batch = await tx.flockBatch.findUnique({ where: { id } });
      if (!batch) throw new HttpError(404, 'That batch was not found');
      await tx.flockBatch.update({ where: { id }, data: { remindersFrom: date(from) } });
      await audit(tx, req, { action: from ? 'Turned reminders on' : 'Turned reminders off', description: `${batch.name}${from ? ` from ${from}` : ''}`, entity: 'flock_batches', entityId: id, before: { from: day(batch.remindersFrom) }, after: { from } });
    });
    return { id };
  });

  // ── The library ──
  const nameTaken = (err: unknown): never => {
    if (isTaken(err, 'name')) throw new HttpError(409, 'Something in the library already has this name', 'name');
    throw err;
  };

  app.post('/products', managers, async (req, res) => {
    const { rules, ...input } = read(productSchema, req.body);
    const { id } = await prisma.$transaction(async (tx) => {
      await checkPhoto(tx, input.photoId);
      const created = await tx.healthProduct.create({ data: { ...input, rules: { create: rules.map(({ ageDays, repeatDays, note }) => ({ ageDays, repeatDays, note })) } } });
      await audit(tx, req, { action: 'Added to the medicine library', description: `${input.name}, a draft`, entity: 'health_products', entityId: created.id, after: { ...input, rules } });
      return created;
    }).catch(nameTaken);
    return res.status(201).send({ id });
  });

  /** Whatever changed, the vet hasn't seen it: the entry is a draft again. */
  app.put<ById>('/products/:id', managers, async (req) => {
    const { rules, ...input } = read(productSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      const before = await tx.healthProduct.findUnique({ where: { id }, include: { rules: { where: { active: true } } } });
      if (!before) throw new HttpError(404, 'That was not found in the library');
      await checkPhoto(tx, input.photoId);
      const kept = rules.flatMap((r) => (r.id ? [r.id] : []));
      if (kept.some((k) => !before.rules.some((r) => r.id === k))) throw new HttpError(409, 'Someone else changed this schedule. Close this and open it again.');
      // A dose that was given stays findable; it just isn't asked for any more.
      await tx.healthRule.updateMany({ where: { productId: id, id: { notIn: kept } }, data: { active: false } });
      for (const { id: ruleId, ageDays, repeatDays, note } of rules) {
        const data = { ageDays, repeatDays, note };
        if (ruleId) await tx.healthRule.update({ where: { id: ruleId }, data });
        else await tx.healthRule.create({ data: { ...data, productId: id } });
      }
      await tx.healthProduct.update({ where: { id }, data: { ...input, approvedAt: null, approvedById: null, vetName: null, vetDate: null } });
      await audit(tx, req, { action: 'Changed the medicine library', description: `${input.name}${before.approvedAt ? ', a draft again' : ''}`, entity: 'health_products', entityId: id, before, after: { ...input, rules } });
    }).catch(nameTaken);
    return { id };
  });

  app.post<ById>('/products/:id/approve', ownerOnly, async (req) => {
    const { vetName, vetDate } = read(approveProductSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      const product = await tx.healthProduct.findUnique({ where: { id } });
      if (!product) throw new HttpError(404, 'That was not found in the library');
      const missing = missingFor(product);
      if (missing.length) throw new HttpError(409, `Add ${missing.join(', ')} first`);
      await tx.healthProduct.update({ where: { id }, data: { approvedAt: new Date(), approvedById: req.staff.id, vetName, vetDate: date(vetDate) } });
      await audit(tx, req, { action: 'Approved a medicine', description: `${product.name}, checked by ${vetName} on ${vetDate}`, entity: 'health_products', entityId: id, after: { ...product, vetName, vetDate } });
    });
    return { id };
  });

  // ── Giving it ──
  app.post('/treatments', anyStaff, async (req, res) => {
    const input = read(treatmentSchema, req.body);
    const { id, productId, batchId, happenedAt, override } = input;
    const result = await prisma.$transaction(async (tx) => {
      // Collections wait meanwhile: they need to know about this withdrawal period.
      await lockEggs(tx);
      const sent = await tx.treatment.findUnique({ where: { id }, include: { heldEggs: true } });
      if (sent) {
        const same = sent.enteredById === req.staff.id && sent.productId === productId && sent.batchId === batchId && sent.birds === input.birds && +sent.happenedAt === +happenedAt;
        if (!same) throw new HttpError(409, 'Your first try was already saved with different details. Check the list before entering it again.');
        return { repeated: true, held: sent.heldEggs.reduce((n, m) => n + m.held!, 0), gone: 0 };
      }
      const [product, batch] = await Promise.all([
        tx.healthProduct.findUnique({ where: { id: productId }, include: { rules: { where: { active: true } } } }),
        tx.flockBatch.findUnique({ where: { id: batchId }, include: { group: true, treatments: { where: { productId, voidedAt: null } } } }),
      ]);
      if (!product) throw new HttpError(422, 'That was not found in the library', 'productId');
      if (!batch) throw new HttpError(422, 'Those birds were not found', 'batchId');
      if (input.ruleId && !product.rules.some((r) => r.id === input.ruleId)) throw new HttpError(409, 'This is not what is due. Close this and look at the list again.', 'productId');
      await checkPhoto(tx, input.photoId);
      if (input.givenById && !(await tx.staff.count({ where: { id: input.givenById, active: true } }))) throw new HttpError(422, 'That person was not found', 'givenById');

      const given = batch.treatments.map(givenOf);
      const on = farmDay(happenedAt);
      const found = warnings({ product: { ...product, approved: Boolean(product.approvedAt) }, batch: { ...datesOf(batch), name: batch.name }, given, day: on, expiresOn: input.expiresOn });
      if (found.length && !(override && req.staff.role !== 'worker')) {
        throw new HttpError(409, `${found.join(' ')} ${req.staff.role === 'worker' ? 'Stop, and ask the owner or manager.' : ''}`.trim(), 'override');
      }
      // The library's number counts. What someone types is only for a product whose number nobody knew.
      const withdrawalDays = product.withdrawalDays ?? input.withdrawalDays;
      const treatment = await tx.treatment.create({
        data: {
          id, productId, batchId, birds: input.birds, happenedAt, lotNumber: input.lotNumber, expiresOn: date(input.expiresOn), eggsApart: input.eggsApart, note: input.note, photoId: input.photoId,
          ruleId: input.ruleId ?? ruleFor(product.rules, datesOf(batch), given, on), dose: product.dose, method: product.method, withdrawalDays,
          overrideReason: found.length ? override : null, enteredById: req.staff.id, givenById: input.givenById ?? req.staff.id,
        },
      });
      const eggs = await holdCollected(tx, treatment, batch.groupId, `${product.name} given to ${batch.group.name}`);
      await audit(tx, req, {
        action: `Recorded a ${product.kind} given`, description: `${product.name} to ${batch.name}, ${batch.group.name}, ${input.birds} birds${found.length ? `. In spite of: ${found.join(' ')} Reason: ${override}` : ''}${eggs.held ? `. ${formatEggs(eggs.held)} held` : ''}`,
        entity: 'treatments', entityId: id, after: { ...treatment, ...eggs },
      });
      return { repeated: false, ...eggs };
    });
    return res.status(result.repeated ? 200 : 201).send({ id, held: result.held, gone: result.gone });
  });

  /** Eggs already held stay held: whether they are safe is the owner's decision. */
  app.post<ById>('/treatments/:id/void', managers, async (req) => {
    const { reason } = read(reasonSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      const found = await tx.treatment.findUnique({ where: { id }, include: { product: NAMES, batch: NAMES } });
      if (!found) throw new HttpError(404, 'That entry was not found');
      if (found.voidedAt) throw new HttpError(409, 'This entry was already cancelled');
      await tx.treatment.update({ where: { id }, data: { voidedAt: new Date(), voidedById: req.staff.id, voidReason: reason } });
      await audit(tx, req, { action: 'Cancelled a treatment entry', description: `${found.product.name} to ${found.batch.name}: ${reason}`, entity: 'treatments', entityId: id, before: found });
    });
    return { id };
  });

  /** Fills in a withdrawal period nobody knew when it was given. */
  app.post<ById>('/treatments/:id/withdrawal', ownerOnly, async (req) => {
    const { days, source } = read(setWithdrawalSchema, req.body);
    const { id } = req.params;
    await prisma.$transaction(async (tx) => {
      await lockEggs(tx);
      const { count } = await tx.treatment.updateMany({ where: { id, withdrawalDays: null, voidedAt: null }, data: { withdrawalDays: days } });
      if (!count) throw new HttpError(409, 'This was already filled in, or the entry was cancelled');
      await audit(tx, req, { action: 'Set a withdrawal period', description: `${days} days, from: ${source}`, entity: 'treatments', entityId: id, after: { days, source } });
    });
    return { id };
  });
}
