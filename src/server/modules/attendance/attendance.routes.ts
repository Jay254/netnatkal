import type { FastifyInstance } from 'fastify';
import { attendanceFixSchema } from '@shared/schemas';
import { addDays, farmDay } from '@shared/time';
import { HttpError, read } from '@server/lib/http';
import { range, readDay } from '@server/lib/range';
import { ANY_STAFF, OWNER_MANAGER } from '@server/middleware/access';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';

const anyStaff = { config: { access: ANY_STAFF } } as const;
const dateOf = (day: string) => new Date(`${day}T00:00:00Z`);
const NAMES = { select: { name: true } } as const;

/** Who was at work, and when. Everyone starts and ends their own day; the owner and manager see all and can correct it. */
export default async function attendanceRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { from?: string; to?: string } }>('/', anyStaff, async (req) => {
    const today = farmDay();
    const { from, to } = range(req.query, addDays(today, -6), today);
    const own = req.staff.role === 'worker' ? { staffId: req.staff.id } : {};
    const [rows, mine, people] = await Promise.all([
      prisma.attendance.findMany({ where: { ...own, day: { gte: dateOf(from), lte: dateOf(to) } }, include: { staff: NAMES, changedBy: NAMES }, orderBy: [{ day: 'desc' }, { inAt: 'asc' }] }),
      prisma.attendance.findUnique({ where: { staffId_day: { staffId: req.staff.id, day: dateOf(today) } } }),
      req.staff.role === 'worker' ? [] : prisma.staff.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, role: true } }),
    ]);
    return {
      today, from, to, people, mine: mine && { inAt: mine.inAt, outAt: mine.outAt },
      rows: rows.map((r) => ({ staffId: r.staffId, name: r.staff.name, day: r.day.toISOString().slice(0, 10), inAt: r.inAt, outAt: r.outAt, changedBy: r.changedBy?.name ?? null, reason: r.reason })),
    };
  });

  /** Tapping twice changes nothing: the first time stands. */
  app.post('/start', anyStaff, async (req) => {
    const key = { staffId: req.staff.id, day: dateOf(farmDay()) };
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.attendance.createMany({ data: { ...key, inAt: new Date() }, skipDuplicates: true });
      if (count) await audit(tx, req, { action: 'Started work', entity: 'attendance' });
    });
    return { started: true };
  });

  app.post('/end', anyStaff, async (req) => {
    const day = dateOf(farmDay());
    await prisma.$transaction(async (tx) => {
      const row = await tx.attendance.findUnique({ where: { staffId_day: { staffId: req.staff.id, day } } });
      if (!row) throw new HttpError(409, 'You haven\'t started work today');
      if (row.outAt) return;
      await tx.attendance.update({ where: { id: row.id }, data: { outAt: new Date() } });
      await audit(tx, req, { action: 'Ended work', entity: 'attendance', entityId: row.id });
    });
    return { ended: true };
  });

  /** For a day somebody forgot to start or end. */
  app.put<{ Params: { staffId: string; day: string } }>('/:staffId/:day', { config: { access: OWNER_MANAGER } }, async (req) => {
    const { inAt, outAt, reason } = read(attendanceFixSchema, req.body);
    const { staffId } = req.params;
    const day = readDay(req.params.day);
    if (farmDay(inAt) !== day) throw new HttpError(422, 'The start must be on that day', 'inAt');
    await prisma.$transaction(async (tx) => {
      const person = await tx.staff.findUnique({ where: { id: staffId } });
      if (!person) throw new HttpError(404, 'That person was not found');
      const key = { staffId, day: dateOf(day) };
      const before = await tx.attendance.findUnique({ where: { staffId_day: key } });
      const data = { inAt, outAt, reason, changedById: req.staff.id };
      const saved = await tx.attendance.upsert({ where: { staffId_day: key }, update: data, create: { ...key, ...data } });
      await audit(tx, req, { action: 'Corrected attendance', description: `${person.name}, ${day}: ${reason}`, entity: 'attendance', entityId: saved.id, before, after: { inAt, outAt } });
    });
    return { staffId, day };
  });
}
