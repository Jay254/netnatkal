import prisma from '@server/services/prisma';

/**
 * Counts failed attempts per key, to slow down password, PIN and code guessing. The counts live in the database
 * (failed_attempts), not in this process's memory: on Vercel several copies of the server answer at once and come and go,
 * and each would otherwise keep a count of its own. Times come from the database's clock, so every copy agrees.
 * `name` keeps each limit's counts apart; the same person can be counted by several limits.
 */
export function attemptLimiter(name: string, max: number, windowMs: number) {
  const of = (key: string) => `${name}:${key}`;
  return {
    async blocked(key: string): Promise<boolean> {
      const rows = await prisma.$queryRaw<unknown[]>`SELECT 1 FROM failed_attempts WHERE key = ${of(key)} AND until > now() AND count >= ${max}::int LIMIT 1`;
      return rows.length > 0;
    },
    async fail(key: string): Promise<void> {
      // One statement, so two wrong tries at the same moment both count.
      await prisma.$executeRaw`
        INSERT INTO failed_attempts (key, count, until) VALUES (${of(key)}, 1, now() + ${windowMs}::int * interval '1 millisecond')
        ON CONFLICT (key) DO UPDATE SET
          count = CASE WHEN failed_attempts.until > now() THEN failed_attempts.count + 1 ELSE 1 END,
          until = CASE WHEN failed_attempts.until > now() THEN failed_attempts.until ELSE EXCLUDED.until END`;
      // Now and then, drop counts that ran out long ago.
      if (Math.random() < 0.05) await prisma.$executeRaw`DELETE FROM failed_attempts WHERE until < now() - interval '1 day'`;
    },
    async clear(key: string): Promise<void> {
      await prisma.failedAttempt.deleteMany({ where: { key: of(key) } });
    },
    /** Forgets failures from everywhere for this sign-in name. For limiters whose keys are `address|name`. */
    async clearName(who: string): Promise<void> {
      await prisma.failedAttempt.deleteMany({ where: { key: { startsWith: `${name}:`, endsWith: `|${who}` } } });
    },
  };
}
