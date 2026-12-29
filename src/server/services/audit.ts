import type { Prisma } from '@prisma/client';
import type { FastifyRequest } from 'fastify';

type Entry = {
  action: string;
  description?: string;
  entity?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  /** Who did it, when they aren't the signed-in person (signing in, resetting a password). */
  by?: { staffId?: string; customerId?: string; name: string };
};

const plain = (value: unknown) => JSON.parse(JSON.stringify(value ?? null));

/**
 * Records who did what. Pass the transaction that makes the change: if the entry can't be saved, neither is the change.
 * Never put passwords, PINs or codes in before/after.
 */
export function audit(tx: Prisma.TransactionClient, req: FastifyRequest, { action, description, entity, entityId, before, after, by }: Entry) {
  const who = by ?? (req.staff ? { staffId: req.staff.id, name: req.staff.name } : { customerId: req.customer.customerId, name: req.customer.name });
  return tx.auditEvent.create({
    data: {
      staffId: who.staffId,
      customerId: who.customerId,
      userName: who.name,
      action,
      description,
      entity,
      entityId,
      ...(before !== undefined || after !== undefined ? { details: plain({ before, after }) } : {}),
      ipAddress: req.ip,
    },
  });
}
