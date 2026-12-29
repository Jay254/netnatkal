/** Who the demo data lets you sign in as. Never loaded in production, because these passwords are public. */
export const DEMO_PASSWORD = 'kuku-demo-1';
export const DEMO_PIN = '482915';
export const DEMO_STAFF = [
  { name: 'Demo Manager', email: 'manager@demo.natnate', phone: '0700000001', role: 'manager' },
  { name: 'Demo Worker', email: 'worker@demo.natnate', phone: '0700000002', role: 'worker' },
] as const;
export const DEMO_CUSTOMER = { name: 'Demo Customer', phone: '0700000003' };
