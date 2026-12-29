/**
 *   npm run demo:load   adds demo staff, a demo customer, the four flock groups and a price
 *   npm run demo:wipe   removes them again
 */
import '@server/lib/env';
import { loadDemo, wipeDemo } from '@server/modules/demo/demo';
import { DEMO_CUSTOMER, DEMO_PASSWORD, DEMO_PIN, DEMO_STAFF } from '@server/modules/demo/people';
import prisma from '@server/services/prisma';

async function main() {
  if (process.argv[2] === 'wipe') {
    const { keptGroups } = await wipeDemo();
    console.log('Demo data removed.');
    if (keptGroups.length) console.log(`Kept, because real entries were added to them: ${keptGroups.join(', ')}`);
    return;
  }
  // The demo passwords are written in the code, so they must never open a live farm.
  if (process.env.NODE_ENV === 'production') throw new Error('Demo accounts are not allowed in production');
  await loadDemo();
  console.log(`Demo data added.\n\nStaff (${DEMO_PASSWORD}):`);
  for (const s of DEMO_STAFF) console.log(`  ${s.role}: ${s.phone}`);
  console.log(`Customer (PIN ${DEMO_PIN}): ${DEMO_CUSTOMER.phone}`);
}

main()
  .catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
