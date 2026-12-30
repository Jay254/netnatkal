import { PORT } from '@server/lib/env';
import next from 'next';
import { COMPANY } from '@shared/brand';
import { buildApp } from '@server/app';
import prisma, { checkDatabase, keepReady } from '@server/services/prisma';

async function main() {
  const web = next({ dev: process.env.NODE_ENV !== 'production', dir: process.cwd(), port: PORT });
  await web.prepare();
  const handlePage = web.getRequestHandler();
  const app = await buildApp((req, res) => handlePage(req, res));

  // '::' accepts IPv4 and IPv6; fall back where IPv6 is disabled.
  await app.listen({ port: PORT, host: '::' }).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== 'EAFNOSUPPORT' && err.code !== 'EADDRNOTAVAIL') throw err;
    return app.listen({ port: PORT, host: '0.0.0.0' });
  });
  console.log(`\n${COMPANY} running on http://localhost:${PORT}`);
  if (!(await checkDatabase())) console.error('Database unreachable. Check that it is running and that DATABASE_URL in .env is correct.');
  const stopTouching = keepReady();

  const shutdown = async () => {
    stopTouching();
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
