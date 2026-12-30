import http, { IncomingMessage, ServerResponse } from 'http';
import Fastify, { FastifyInstance, LogController } from 'fastify';
import { HttpError } from '@server/lib/http';
import { guardRoutes } from '@server/middleware/access';
import authRoutes from '@server/modules/auth/auth.routes';
import attendanceRoutes from '@server/modules/attendance/attendance.routes';
import eggRoutes from '@server/modules/eggs/eggs.routes';
import healthRoutes from '@server/modules/health/health.routes';
import flockRoutes from '@server/modules/flock/flock.routes';
import { closeRoutes, expenseRoutes } from '@server/modules/money/money.routes';
import { reportRoutes } from '@server/modules/money/reports.routes';
import customerRoutes from '@server/modules/sales/customers.routes';
import { orderRoutes, saleRoutes } from '@server/modules/sales/sales.routes';
import settingsRoutes from '@server/modules/settings/settings.routes';
import shopRoutes from '@server/modules/shop/shop.routes';
import staffRoutes from '@server/modules/staff/staff.routes';
import { purchaseRoutes, supplierRoutes } from '@server/modules/stores/buying.routes';
import storeRoutes from '@server/modules/stores/stores.routes';
import { checkDatabase, isConnectionProblem, noteUse } from '@server/services/prisma';

type PageHandler = (req: IncomingMessage, res: ServerResponse) => unknown;

/** Paths Fastify answers; everything else is a page or a static file and goes to Next.js. */
const API_PATH = /^\/(api|health)(?=[/?]|$)/;

export async function buildApp(handlePage: PageHandler): Promise<FastifyInstance> {
  const app = Fastify({
    // Pages are handed to Next.js before Fastify sees them, so API hooks and body parsing never touch them.
    serverFactory: (handleApi, opts) => {
      const server = http.createServer((req, res) => {
        if (API_PATH.test(req.url || '')) handleApi(req, res);
        else void handlePage(req, res);
      });
      // Fastify only applies its own timeouts to servers it creates itself.
      server.keepAliveTimeout = (opts.keepAliveTimeout as number | undefined) ?? 72_000;
      server.requestTimeout = (opts.requestTimeout as number | undefined) ?? 0;
      return server;
    },
    logger: { level: process.env.LOG_LEVEL || 'info' },
    logController: new LogController({ disableRequestLogging: true }),
    routerOptions: { ignoreTrailingSlash: true },
    // nginx on the same host is the only proxy, so only trust X-Forwarded-For from loopback.
    trustProxy: ['127.0.0.1', '::1'],
  });

  app.addHook('onRequest', async (req, reply) => {
    if (req.url.startsWith('/api/')) noteUse();
    reply.header('Cache-Control', 'no-store');
  });
  guardRoutes(app);

  app.setNotFoundHandler((_req, reply) => {
    reply.status(404).send({ message: 'Not found' });
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    if (err instanceof HttpError) return reply.status(err.statusCode).send({ message: err.message, field: err.field });
    if (isConnectionProblem(err)) {
      req.log.warn(`Database not reached for ${req.method} ${req.routeOptions.url}: ${err.message.trim().split('\n').pop()}`);
      return reply.status(503).send({ message: 'The farm records can\'t be reached right now. Check the internet connection, then try again.' });
    }
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) req.log.error(err);
    reply.status(status).send({ message: status >= 500 ? 'Something went wrong. Please try again.' : err.message });
  });

  app.get('/health', { config: { access: 'public' } }, async (_req, reply) => {
    const dbOk = await checkDatabase();
    return reply.status(dbOk ? 200 : 503).send({ status: dbOk ? 'ok' : 'degraded', database: dbOk ? 'connected' : 'unreachable' });
  });

  // Staff side. Customers use /api/shop only.
  await app.register(authRoutes, { prefix: '/api/farm/auth' });
  await app.register(staffRoutes, { prefix: '/api/farm/staff' });
  await app.register(flockRoutes, { prefix: '/api/farm/flock' });
  await app.register(healthRoutes, { prefix: '/api/farm/health' });
  await app.register(eggRoutes, { prefix: '/api/farm/eggs' });
  await app.register(settingsRoutes, { prefix: '/api/farm/settings' });
  await app.register(saleRoutes, { prefix: '/api/farm/sales' });
  await app.register(orderRoutes, { prefix: '/api/farm/orders' });
  await app.register(customerRoutes, { prefix: '/api/farm/customers' });
  await app.register(storeRoutes, { prefix: '/api/farm/stores' });
  await app.register(supplierRoutes, { prefix: '/api/farm/suppliers' });
  await app.register(purchaseRoutes, { prefix: '/api/farm/purchases' });
  await app.register(expenseRoutes, { prefix: '/api/farm/expenses' });
  await app.register(closeRoutes, { prefix: '/api/farm/closes' });
  await app.register(reportRoutes, { prefix: '/api/farm/reports' });
  await app.register(attendanceRoutes, { prefix: '/api/farm/attendance' });
  await app.register(shopRoutes, { prefix: '/api/shop' });

  return app;
}
