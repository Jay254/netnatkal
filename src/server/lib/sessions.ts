import crypto from 'crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

const DAY_MS = 86_400_000;
/** How long a checked session is trusted before asking the database again. Changes made here take effect at once (see forget). */
const CACHE_MS = 30_000;

const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

function readCookie(req: FastifyRequest, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim() || null;
  }
  return null;
}

type Options<Person> = {
  cookie: string;
  /** The cookie is only sent to these addresses, so one side's session never reaches the other. */
  path: string;
  days: number;
  save: (row: { id: string; ownerId: string; expiresAt: Date }) => Promise<unknown>;
  /** The person behind a session that is still valid, or null. */
  load: (id: string) => Promise<Person | null>;
  remove: (id: string) => Promise<unknown>;
};

/** Sign-ins kept in the database and named by a random cookie that page scripts can't read. */
export function sessionStore<Person>({ cookie, path, days, save, load, remove }: Options<Person>) {
  const cache = new Map<string, { person: Person; until: number }>();
  const setCookie = (req: FastifyRequest, res: FastifyReply, value: string, maxAge: number) =>
    res.header('Set-Cookie', `${cookie}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${req.protocol === 'https' ? '; Secure' : ''}`);

  return {
    async start(req: FastifyRequest, res: FastifyReply, ownerId: string): Promise<void> {
      const token = crypto.randomBytes(32).toString('base64url');
      await save({ id: hash(token), ownerId, expiresAt: new Date(Date.now() + days * DAY_MS) });
      setCookie(req, res, token, days * 86_400);
    },
    async find(req: FastifyRequest): Promise<Person | null> {
      const token = readCookie(req, cookie);
      if (!token) return null;
      const id = hash(token);
      const known = cache.get(id);
      if (known && known.until > Date.now()) return known.person;
      const person = await load(id);
      if (cache.size > 2000) cache.clear();
      if (person) cache.set(id, { person, until: Date.now() + CACHE_MS });
      else cache.delete(id);
      return person;
    },
    async end(req: FastifyRequest, res: FastifyReply): Promise<void> {
      const token = readCookie(req, cookie);
      if (token) {
        cache.delete(hash(token));
        await remove(hash(token));
      }
      setCookie(req, res, '', 0);
    },
    /** Call after changing or signing out people, so the next request looks them up again. */
    forget: () => cache.clear(),
  };
}
