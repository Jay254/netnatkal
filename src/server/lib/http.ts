import { Prisma } from '@prisma/client';
import type { z } from 'zod';

/** A problem to explain to the person: the message is shown to them. */
export class HttpError extends Error {
  constructor(public statusCode: number, message: string, public field?: string) {
    super(message);
  }
}

/** Checks a request body against a schema, or answers 422 with the first problem and the field it is about. */
export function read<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new HttpError(422, issue.message, issue.path.join('.') || undefined);
}

/** Whether a write failed because another row already has this value (`field` as in the Prisma schema). */
export function isTaken(err: unknown, field: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return false;
  const target = err.meta?.target;
  return Array.isArray(target) ? target.includes(field) : String(target ?? '').includes(field);
}
