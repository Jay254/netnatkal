import { Prisma, PrismaClient } from '@prisma/client';

/*
 * The database is far away (Neon, US East). Opening a connection takes several round trips: 2 to 5 s from Kenya, and 10 s
 * or more on a bad line, while one that is already open answers in under a second. Prisma gives up opening after 5 s and
 * closes connections nobody used for 5 minutes. So: wait longer, try again when the database couldn't be reached, open
 * few connections, and keep them open while people are working (keepReady).
 * Waiting and trying again together stay under 20 s, which is how long the phone app waits for an answer.
 */
const CONNECT_SECONDS = 15;
const RETRY_FOR_MS = 4_000;
const PAUSE_MS = 400;
const CONNECTIONS = 5;
const WAITS = { connect_timeout: CONNECT_SECONDS, pool_timeout: 15, connection_limit: CONNECTIONS, max_idle_connection_lifetime: 0 };

/** Neon stops the database, and closes its connections, after 5 quiet minutes. */
const TOUCH_EVERY_MS = 60_000;
/** After this long without anyone using the app, let Neon stop it, because its running time is paid for. */
const QUIET_AFTER_MS = 15 * 60_000;

const CANT_REACH = ['P1001', 'P1002'];
/** The connection was lost during the work, so a write may or may not have been saved. */
const LOST = ['P1017'];
/** No connection came free in time. */
const BUSY = ['P2024'];
const READS = new Set(['findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany', 'count', 'aggregate', 'groupBy']);

function codeOf(err: unknown): string {
  if (err instanceof Prisma.PrismaClientInitializationError) return err.errorCode ?? 'P1001';
  return err instanceof Prisma.PrismaClientKnownRequestError ? err.code : '';
}

/** Whether a request failed because of the connection to the database, not because of what was asked. */
export const isConnectionProblem = (err: unknown) => [...CANT_REACH, ...LOST, ...BUSY].includes(codeOf(err));

/** Runs again while `mayRepeat` says it is safe. */
async function persist<T>(run: () => Promise<T>, mayRepeat: (code: string) => boolean): Promise<T> {
  const start = Date.now();
  for (;;) {
    try {
      return await run();
    } catch (err) {
      if (!mayRepeat(codeOf(err)) || Date.now() - start > RETRY_FOR_MS) throw err;
      await new Promise((done) => setTimeout(done, PAUSE_MS));
    }
  }
}

/** The address with our limits, unless it sets its own. */
export function withWaits(address: string): string {
  const url = new URL(address);
  for (const [name, value] of Object.entries(WAITS)) {
    if (!url.searchParams.has(name)) url.searchParams.set(name, String(value));
  }
  return url.toString();
}

export function connect(address: string | undefined): PrismaClient {
  const base = new PrismaClient({
    ...(address && { datasources: { db: { url: withWaits(address) } } }),
    log: process.env.NODE_ENV === 'development' ? ['warn'] : [],
    // The 5 s default is tight over a long network path to the database.
    transactionOptions: { maxWait: 15_000, timeout: 20_000 },
  });
  const client = base.$extends({
    query: {
      $allOperations: ({ operation, args, query }) =>
        // A write is only repeated when it never reached the database, so nothing is saved twice.
        persist(() => query(args), (code) => CANT_REACH.includes(code) || (LOST.includes(code) && READS.has(operation))),
    },
  }) as unknown as PrismaClient;

  // Opening a transaction isn't a query, so it needs its own retry: only while none of its work has begun.
  const open = client.$transaction.bind(client) as (work: unknown, options?: unknown) => Promise<unknown>;
  const $transaction = (work: unknown, options?: unknown) => {
    if (typeof work !== 'function') return open(work, options);
    let begun = false;
    const once = (tx: unknown) => {
      begun = true;
      return work(tx);
    };
    return persist(() => open(once, options), (code) => !begun && [...CANT_REACH, ...LOST].includes(code));
  };
  return new Proxy(client, { get: (target, key) => (key === '$transaction' ? $transaction : Reflect.get(target, key)) });
}

const prisma = connect(process.env.DATABASE_URL);

export async function checkDatabase(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

let lastUse = Date.now();
/** Someone is using the app. */
export const noteUse = () => void (lastUse = Date.now());

/** Touches every connection now and then while the app is in use, so people rarely wait for a new one. Returns how to stop. */
export function keepReady(db: PrismaClient = prisma, every = TOUCH_EVERY_MS, quietAfter = QUIET_AFTER_MS): () => void {
  let busy = false;
  const touch = async () => {
    if (busy || Date.now() - lastUse > quietAfter) return;
    busy = true;
    // The short sleep keeps each one occupied, so the questions go out on different connections.
    await Promise.allSettled(Array.from({ length: CONNECTIONS }, () => db.$executeRaw`SELECT pg_sleep(0.3)`));
    busy = false;
  };
  void touch();
  const timer = setInterval(() => void touch(), every);
  timer.unref();
  return () => clearInterval(timer);
}

export default prisma;
