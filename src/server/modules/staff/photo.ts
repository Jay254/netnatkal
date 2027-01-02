import type { FastifyReply, FastifyRequest } from 'fastify';
import { photoSchema } from '@shared/schemas';
import { HttpError, read } from '@server/lib/http';
import { photoVersion, staffSessions } from '@server/middleware/access';
import { audit } from '@server/services/audit';
import prisma from '@server/services/prisma';

/** The browser sends a JPEG it has already cropped to a square and shrunk. Anything else is refused. */
function jpegOf(body: unknown): Uint8Array<ArrayBuffer> {
  const { image } = read(photoSchema, body);
  const bytes = new Uint8Array(Buffer.from(image, 'base64'));
  const isJpeg = bytes.length > 100 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!isJpeg) throw new HttpError(422, 'That file is not a photo. Choose a JPEG or phone picture.', 'image');
  if (bytes.length > 150_000) throw new HttpError(422, 'That photo is too big. Choose another.', 'image');
  return bytes;
}

/** Sets or replaces someone's photo, with the audit entry in the same transaction. */
export async function savePhoto(req: FastifyRequest, staffId: string) {
  const image = jpegOf(req.body);
  const photo = await prisma.$transaction(async (tx) => {
    const staff = await tx.staff.findUnique({ where: { id: staffId }, select: { name: true } });
    if (!staff) throw new HttpError(404, 'That staff member was not found');
    const saved = await tx.staffPhoto.upsert({ where: { staffId }, create: { staffId, image }, update: { image }, select: { updatedAt: true } });
    await audit(tx, req, { action: staffId === req.staff.id ? 'Changed own photo' : 'Changed staff photo', description: staffId === req.staff.id ? undefined : staff.name, entity: 'staff', entityId: staffId });
    return saved;
  });
  staffSessions.forget();
  return { photo: photoVersion(photo) };
}

export async function removePhoto(req: FastifyRequest, staffId: string) {
  await prisma.$transaction(async (tx) => {
    const staff = await tx.staff.findUnique({ where: { id: staffId }, select: { name: true } });
    if (!staff) throw new HttpError(404, 'That staff member was not found');
    const { count } = await tx.staffPhoto.deleteMany({ where: { staffId } });
    if (count) await audit(tx, req, { action: staffId === req.staff.id ? 'Removed own photo' : 'Removed staff photo', description: staffId === req.staff.id ? undefined : staff.name, entity: 'staff', entityId: staffId });
  });
  staffSessions.forget();
  return { photo: null };
}

/** The photo itself. Its address carries the version, so a browser may keep it until the photo changes. */
export async function sendPhoto(staffId: string, res: FastifyReply) {
  const photo = await prisma.staffPhoto.findUnique({ where: { staffId }, select: { image: true } });
  if (!photo) throw new HttpError(404, 'No photo');
  return res.header('content-type', 'image/jpeg').header('cache-control', 'private, max-age=31536000, immutable').send(Buffer.from(photo.image));
}
