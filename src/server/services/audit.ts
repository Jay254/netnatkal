import prisma from '@server/services/prisma';

type AuditInput = { userId?: string; userName: string; action: string; description?: string; ipAddress?: string };

/** Records an action. A failure here never fails the request it belongs to. */
export async function logAudit(data: AuditInput): Promise<void> {
  try {
    await prisma.auditEvent.create({ data });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}
