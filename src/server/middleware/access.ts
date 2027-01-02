import type { FastifyInstance } from 'fastify';
import type { Role } from '@shared/schemas';
import { HttpError } from '@server/lib/http';
import { sessionStore } from '@server/lib/sessions';
import prisma from '@server/services/prisma';

/*
 * The one place that decides who may call what. Every API route states its audience:
 *
 *   app.get('/prices', { config: { access: ['owner', 'manager'] } }, handler)
 *
 * A route that doesn't say so stops the server from starting, so a missing check can't be released.
 */
export type Access = 'public' | 'customer' | readonly [Role, ...Role[]];
export const ANY_STAFF = ['owner', 'manager', 'worker'] as const;
export const OWNER_MANAGER = ['owner', 'manager'] as const;
export const OWNER = ['owner'] as const;

/** `photo` is a version (when it last changed) for the photo's address, or null when they have none. */
export type SignedInStaff = { id: string; name: string; email: string | null; phone: string | null; role: Role; mustChangePassword: boolean; photo: string | null };
export const photoVersion = (photo: { updatedAt: Date } | null) => (photo ? photo.updatedAt.getTime().toString(36) : null);
export type SignedInCustomer = { accountId: string; customerId: string; name: string; phone: string };

declare module 'fastify' {
  interface FastifyContextConfig {
    access?: Access;
    /** Open to staff who still have to replace the password the owner gave them. */
    beforePasswordChange?: boolean;
  }
  interface FastifyRequest {
    staff: SignedInStaff;
    customer: SignedInCustomer;
  }
}

export const staffSessions = sessionStore<SignedInStaff>({
  cookie: 'farm_session',
  path: '/api/farm',
  days: 30,
  save: ({ id, ownerId, expiresAt, userAgent }) => prisma.staffSession.create({ data: { id, staffId: ownerId, expiresAt, userAgent } }),
  load: async (id) => {
    const session = await prisma.staffSession.findUnique({ where: { id }, include: { staff: { include: { photo: { select: { updatedAt: true } } } } } });
    if (!session || session.expiresAt <= new Date() || !session.staff.active) return null;
    const { id: staffId, name, email, phone, role, mustChangePassword, photo } = session.staff;
    return { id: staffId, name, email, phone, role, mustChangePassword, photo: photoVersion(photo) };
  },
  remove: (id) => prisma.staffSession.deleteMany({ where: { id } }),
  // "Last used" moves on at most every five minutes, so browsing doesn't write to the database on every page.
  // A sign-in from before devices were noted learns its browser the first time it is used.
  touch: (id, userAgent) => prisma.$transaction([
    prisma.staffSession.updateMany({ where: { id, lastUsedAt: { lt: new Date(Date.now() - 5 * 60_000) } }, data: { lastUsedAt: new Date() } }),
    prisma.staffSession.updateMany({ where: { id, userAgent: null }, data: { userAgent } }),
  ]),
});

export const customerSessions = sessionStore<SignedInCustomer>({
  cookie: 'shop_session',
  path: '/api/shop',
  days: 90,
  save: ({ id, ownerId, expiresAt }) => prisma.customerSession.create({ data: { id, accountId: ownerId, expiresAt } }),
  load: async (id) => {
    const session = await prisma.customerSession.findUnique({ where: { id }, include: { account: { include: { customer: true } } } });
    if (!session || session.expiresAt <= new Date() || !session.account.active) return null;
    const { account } = session;
    return { accountId: account.id, customerId: account.customerId, name: account.customer.name, phone: account.phone };
  },
  remove: (id) => prisma.customerSession.deleteMany({ where: { id } }),
});

const SIGN_IN = 'Please sign in again';

/** Adds the checks. Must run before any route is registered. */
export function guardRoutes(app: FastifyInstance): void {
  app.addHook('onRoute', ({ url, config }) => {
    const access = config?.access;
    if (!access) throw new Error(`Route ${url} doesn't say who may use it: add config.access`);
    const side = url.startsWith('/api/farm/') ? 'farm' : url.startsWith('/api/shop/') ? 'shop' : null;
    if (access !== 'public' && side !== (access === 'customer' ? 'shop' : 'farm')) {
      throw new Error(`Route ${url} is on the wrong side for its audience`);
    }
  });

  app.addHook('onRequest', async (req) => {
    if (req.is404) return;
    // Another website must not be able to act through someone's signed-in browser.
    const { origin } = req.headers;
    if (origin && req.method !== 'GET' && req.method !== 'HEAD' && URL.parse(origin)?.host !== req.headers.host) {
      throw new HttpError(403, 'This request came from another website');
    }

    const { access, beforePasswordChange } = req.routeOptions.config;
    if (access === 'public') return;
    if (access === 'customer') {
      const customer = await customerSessions.find(req);
      if (!customer) throw new HttpError(401, SIGN_IN);
      req.customer = customer;
      return;
    }
    const staff = await staffSessions.find(req);
    if (!staff) throw new HttpError(401, SIGN_IN);
    if (!access?.includes(staff.role)) throw new HttpError(403, 'Your account can\'t do this. Ask the farm owner.');
    if (staff.mustChangePassword && !beforePasswordChange) throw new HttpError(403, 'Choose your own password first');
    req.staff = staff;
  });
}
