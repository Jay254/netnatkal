import http, { IncomingMessage, ServerResponse } from 'http';
import Fastify, { FastifyInstance, LogController } from 'fastify';
import { HttpError } from '@server/lib/http';
import { guardRoutes } from '@server/middleware/access';
import authRoutes from '@server/modules/auth/auth.routes';
import eggRoutes from '@server/modules/eggs/eggs.routes';
import flockRoutes from '@server/modules/flock/flock.routes';
import settingsRoutes from '@server/modules/settings/settings.routes';
import shopRoutes from '@server/modules/shop/shop.routes';
import staffRoutes from '@server/modules/staff/staff.routes';
import { checkDatabase } from '@server/services/prisma';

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

  app.addHook('onRequest', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
  });
  guardRoutes(app);

  app.setNotFoundHandler((_req, reply) => {
    reply.status(404).send({ message: 'Not found' });
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    if (err instanceof HttpError) return reply.status(err.statusCode).send({ message: err.message, field: err.field });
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
  await app.register(eggRoutes, { prefix: '/api/farm/eggs' });
  await app.register(settingsRoutes, { prefix: '/api/farm/settings' });
  await app.register(shopRoutes, { prefix: '/api/shop' });

  return app;
}
