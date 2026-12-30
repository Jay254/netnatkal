import type { FastifyInstance } from 'fastify';
import { buildApp } from '@server/app';

/*
 * On Vercel there is no long-running server: Next.js answers pages, and each /api request reaches this function, which hands
 * it to the same Fastify app `npm run dev` and `npm start` use. The routes, checks and access rules are not changed.
 * Locally this file is never used: server.ts sends /api to Fastify before Next.js sees it.
 */
let ready: Promise<FastifyInstance> | null = null;
function api(): Promise<FastifyInstance> {
  ready ??= buildApp(() => {
    throw new Error('Pages are answered by Next.js on Vercel');
  }).then(async (app) => {
    await app.ready();
    return app;
  });
  // A failed start is tried again on the next request instead of being kept.
  ready.catch(() => (ready = null));
  return ready;
}

/** Vercel says who is asking in x-real-ip and overwrites x-forwarded-for, so neither can be made up by the visitor. */
const visitor = (headers: Headers) => headers.get('x-real-ip') || headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

export async function handle(req: Request): Promise<Response> {
  const app = await api();
  const url = new URL(req.url);
  const headers: Record<string, string> = {};
  req.headers.forEach((value, name) => (headers[name] = value));
  // app.ts trusts these two from loopback only, so the request comes "from" loopback carrying what Vercel told us:
  // the visitor's address (the sign-in limits count per address) and https (cookies are then marked Secure).
  headers['x-forwarded-for'] = visitor(req.headers);
  headers['x-forwarded-proto'] = url.protocol.replace(':', '');
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const res = await app.inject({
    method: req.method as 'GET',
    url: url.pathname + url.search,
    headers,
    remoteAddress: '127.0.0.1',
    ...(hasBody && { payload: Buffer.from(await req.arrayBuffer()) }),
  });
  const out = new Headers();
  for (const [name, value] of Object.entries(res.headers)) {
    if (value === undefined || name === 'content-length' || name === 'transfer-encoding' || name === 'connection') continue;
    for (const one of Array.isArray(value) ? value : [value]) out.append(name, String(one));
  }
  const empty = res.statusCode === 204 || res.statusCode === 304 || req.method === 'HEAD';
  return new Response(empty ? null : new Uint8Array(res.rawPayload), { status: res.statusCode, headers: out });
}
