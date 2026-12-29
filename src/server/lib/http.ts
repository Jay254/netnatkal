import type { AuthPayload } from '@server/middleware/auth';

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthPayload;
  }
}
