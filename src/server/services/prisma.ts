import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  log: ['error', ...(process.env.NODE_ENV === 'development' ? (['warn'] as const) : [])],
  // The 5 s default is tight over a long network path to the database.
  transactionOptions: { maxWait: 10_000, timeout: 20_000 },
});

export async function checkDatabase(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export default prisma;
