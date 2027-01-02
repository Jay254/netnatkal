import bcrypt from 'bcrypt';
import type { Prisma, Staff } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { editStaffSchema, newStaffSchema, setPasswordSchema } from '@shared/schemas';
import { HttpError, isTaken, read } from '@server/lib/http';
import { ANY_STAFF, OWNER, photoVersion, staffSessions } from '@server/middleware/access';
import { forgetLoginFailures } from '@server/modules/auth/auth.routes';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';
import { removePhoto, savePhoto, sendPhoto } from './photo';

type ById = { Params: { id: string } };

const view = ({ id, name, email, phone, role, active, demo, mustChangePassword, photo }: Staff & { photo?: { updatedAt: Date } | null }) => ({ id, name, email, phone, role, active, demo, mustChangePassword, photo: photoVersion(photo ?? null) });
const withPhoto = { photo: { select: { updatedAt: true } } } as const;
const ownerOnly = { config: { access: OWNER } } as const;

function explainTaken(err: unknown): never {
  if (isTaken(err, 'phone')) throw new HttpError(409, 'Another staff member uses this phone number', 'phone');
  if (isTaken(err, 'email')) throw new HttpError(409, 'Another staff member uses this email', 'email');
  throw err;
}

async function find(tx: Prisma.TransactionClient, id: string) {
  const staff = await tx.staff.findUnique({ where: { id } });
  if (!staff) throw new HttpError(404, 'That staff member was not found');
  return staff;
}

/** Staff accounts. Only the owner gets here, and this is the only way to make one besides `npm run owner:create`. */
export default async function staffRoutes(app: FastifyInstance) {
  app.get('/', ownerOnly, async () => {
    const staff = await prisma.staff.findMany({ orderBy: [{ active: 'desc' }, { role: 'asc' }, { name: 'asc' }], include: withPhoto });
    return { staff: staff.map(view) };
  });

  app.post('/', ownerOnly, async (req, res) => {
    const { password, ...input } = read(newStaffSchema, req.body);
    const hash = await bcrypt.hash(password, 10);
    const staff = await prisma.$transaction(async (tx) => {
      const created = await tx.staff.create({ data: { ...input, password: hash, mustChangePassword: true } });
      await audit(tx, req, { action: 'Added staff', description: `${created.name}, ${created.role}`, entity: 'staff', entityId: created.id, after: view(created) });
      return created;
    }).catch(explainTaken);
    return res.status(201).send({ staff: view(staff) });
  });

  app.put<ById>('/:id', ownerOnly, async (req) => {
    const input = read(editStaffSchema, req.body);
    const { id } = req.params;
    if (id === req.staff.id && (input.role !== 'owner' || !input.active)) {
      throw new HttpError(409, 'You can\'t turn off your own account or stop being the owner. Ask another owner to do it.');
    }
    const staff = await prisma.$transaction(async (tx) => {
      const before = await find(tx, id);
      const after = await tx.staff.update({ where: { id }, data: input });
      if (!after.active) await tx.staffSession.deleteMany({ where: { staffId: id } });
      const action = before.active === after.active ? 'Changed staff details' : after.active ? 'Turned staff account on' : 'Turned staff account off';
      await audit(tx, req, { action, description: after.name, entity: 'staff', entityId: id, before: view(before), after: view(after) });
      return after;
    }).catch(explainTaken);
    staffSessions.forget();
    return { staff: view(staff) };
  });

  /** Anyone signed in may see a colleague's photo; only the owner sets or removes someone else's (your own is under /auth/photo). */
  app.get<ById>('/:id/photo', { config: { access: ANY_STAFF } }, async (req, res) => sendPhoto(req.params.id, res));
  app.put<ById>('/:id/photo', ownerOnly, async (req) => savePhoto(req, req.params.id));
  app.delete<ById>('/:id/photo', ownerOnly, async (req) => removePhoto(req, req.params.id));

  /** For someone who forgot theirs: they choose a new one at the next sign-in. */
  app.post<ById>('/:id/password', ownerOnly, async (req) => {
    const { password } = read(setPasswordSchema, req.body);
    const { id } = req.params;
    if (id === req.staff.id) throw new HttpError(409, 'Change your own password in My account');
    const hash = await bcrypt.hash(password, 10);
    const person = await prisma.$transaction(async (tx) => {
      const staff = await find(tx, id);
      await tx.staff.update({ where: { id }, data: { password: hash, mustChangePassword: true } });
      await tx.staffSession.deleteMany({ where: { staffId: id } });
      await audit(tx, req, { action: 'Gave staff a new password', description: staff.name, entity: 'staff', entityId: id });
      return staff;
    });
    staffSessions.forget();
    await forgetLoginFailures(person);
    return { message: 'Password set' };
  });
}
