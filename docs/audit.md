# Template audit

Done 29 December 2026 by reading the code. Nothing was changed.

There are two copies to look at:

- **The current app** (`Natnate-Limited`): the template with the school POS removed. It has sign-in, password reset, an app shell and an empty home page.
- **The full template** (`../Nextjs-code-smartpos-backup`): SmartPOS, a school cafeteria system. About 41,000 lines. We take ideas and some code from it.

## What it is built with

| Part | What we found |
| --- | --- |
| Framework | Next.js 16.5.3, React 19.3.1, TypeScript 5.9 (strict in the current app) |
| Router | App Router, but every page is a browser-only page around a file in `src/views`. A small wrapper (`src/lib/router.tsx`) imitates React Router |
| Server | Fastify 5 answers `/api` in the same process as Next.js, on one port |
| Database | PostgreSQL on Neon (US East), through Prisma 6.19 |
| Database changes | `prisma db push`. No migration history |
| Sign-in | Email or phone + password (bcrypt). A 7-day token kept in the browser's local storage |
| Look | Tailwind 3 plus our own CSS design system. Icons from lucide, dialogs from SweetAlert2 |
| State | React context for the signed-in person. Pages fetch their own data. No state library |
| Tests | **None.** No lint setup either |
| Offline / installable | **None** |

## Modules in the full template

| Module | Real or not | For the farm |
| --- | --- | --- |
| Counter sales | Works, but decimal money, one payment method per sale, and no way to void | Rewrite. Keep the idea of one database transaction per sale, and the lock used for numbering |
| Invoices | Works, built for **credit** (eat now, pay later) | Rewrite. Credit is the opposite of our rule |
| M-Pesa | Works through **KopoKopo**, a middleman. There is no Daraja code | Rewrite. Keep the lessons: one-at-a-time handling per receipt number, tidy-up of stuck prompts |
| Stock | Works, but the balance is a stored number beside the movements, in decimals, and can go negative | Rewrite as a ledger |
| Expenses | Basic: category, amount, description. No receipt photo or supplier | Rebuild |
| Daily report | Real figures, Kenyan day boundaries handled properly | Adapt the approach |
| Suppliers | Works | Adapt for expenses |
| Audit log | Works, but a failed log entry is ignored | Adapt: for stock and money the log must save or the change must not |
| Backup and restore | Works, includes a trial run. **Manual only**, never scheduled | Adapt and schedule |
| PDF receipts and invoices | Works (jsPDF, till-roll size) | Adapt |
| Photo upload | Works. Photos are publicly readable | Adapt with private storage |
| SMS (Advanta) | Works, needs a paid account | Keep for later |
| Live updates (socket.io) | Works | Leave out. Payment screens can check every few seconds |
| Students, parents, wallets, fingerprints, attendance, kitchen, menu, SMS campaigns, kiosk | School features | Remove (already out of the current app) |

**Fake data:** no screens show made-up numbers. Three things look finished but are not: Google sign-in settings exist with no code behind them; sales have a "voided" status that nothing can set; and one script exists to clear "simulated" wallet data.

## Problems found

### Serious, in the full template. Do not carry over

These are also in the original `backend/`. **If SmartPOS is live, they need fixing there.**

1. **A fake payment can be made to look real.** The payment status address needs no sign-in and fetches whatever web address the caller gives it, sending our KopoKopo access token along. Someone could point it at their own server, collect the token, and answer "paid". The template would then credit a wallet or complete a sale. (`kopokopo.routes.ts`, `GET /status`)
2. **Pay KES 1 for a full basket.** The amount paid is never compared with the basket total. (`completePosSaleFromPayment`)
3. **Anyone can record a cash sale.** `POST /api/pos/kiosk-cash-order` needs no sign-in and reduces stock.
4. **Fingerprint data is public.** `GET /api/pos/kiosk/student-fingerprint/:regNo` returns a student's stored fingerprint to anyone who knows a registration number.
5. **Known default secret.** If `JWT_SECRET` is missing, the template signs people in with a key written in the code.
6. **Any signed-in person can look up any staff member or student** by id.

### Would break our rules

- Money and stock are decimals.
- Invoice numbers can be reused: the next number is the highest existing one plus one, and invoices can be deleted.
- Sales are not protected against two people selling the last stock at the same moment.
- Invoices, users, suppliers, and students with all their sales can be permanently deleted.
- Permissions are written by hand inside each route, so one is easy to forget.

### In the current app

| Problem | Plan |
| --- | --- |
| Turning off a staff account does not sign that person out for up to 7 days: only the session check looks at it | Slice 1: sessions kept in the database, ended at once |
| The sign-in token is readable by any script on the page | Slice 1: secure cookie |
| `db:push` can drop columns, and their data, without a history | Slice 1: proper migrations |
| Demo owner account uses the password `1234567890` | Change before the app goes online |
| The farm shares a Neon project and login with the live SmartPOS database | Own Neon project before real use |
| The database is in the US. The template's own notes measured about a quarter of a second per question from Kenya | Move it next to the server before real use |
| 7 known security warnings in packages (bcrypt's installer, nodemailer, Prisma's command-line tool) | Slice 1: update bcrypt and nodemailer. The Prisma one is in its command-line tool; its fix is a major version jump, so review it separately |
| No tests, no lint, no automatic backup | Tests and lint in slice 1, backups in slice 3 |

Type checks pass today. The `.env` file has never been committed.

## Keep, adapt, remove

- **Keep:** the single-process setup, Fastify + Prisma + PostgreSQL, folder layout (`src/app`, `src/views`, `src/server/modules`), the design system and hen, the sign-in page, attempt limits, email reset, phone number handling.
- **Adapt:** app shell and navigation, audit log, daily report approach, PDF code, backup and restore, photo upload, suppliers.
- **Remove:** nothing more to delete. The school modules are already out, and the backup folder stays as reference.
