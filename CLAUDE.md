# Netnat & Kal Limited: egg farm management

Egg farm in Chematich, near Kitale, Kenya. KES, Africa/Nairobi. Staff are farm workers on phones: speed and clarity of entry beat features.

Read [docs/plan.md](docs/plan.md) before building. Record decisions in [docs/decisions.md](docs/decisions.md) and new ideas in [docs/backlog.md](docs/backlog.md).

## How to work
- Build one slice at a time, end to end (database, server, screens, tests). Then stop for the owner's approval.
- Ask before adding a major package, changing the database or deleting a module.
- Run lint, type checks and tests before calling a slice done. Say plainly what is unfinished.

## Domain rules. Do not break these
1. Eggs are stored as whole eggs. A tray is 30. Show "52 trays + 14 eggs". Never store decimal trays. People type trays first; eggs of a part tray only when they say one tray isn't full.
2. Money is whole shillings (integers).
3. Prices have history. A sale keeps the price it used.
4. Egg stock is the sum of ledger movements. Nobody edits a stock figure.
5. Broken at collection never enters stock. Broken in the store leaves stock.
6. Gifts reduce stock, add no revenue, and record who, how many, why, who approved and the value.
7. No credit. Eggs are released only when payments equal the total. Never build customer debt.
8. Reservations expire (15 minutes by default). A late payment goes to staff and is never lost.
9. Sales and payments are separate, linked records. An M-Pesa receipt number counts once.
10. Never trust the browser or a callback alone: confirm payment on the server with Daraja.
11. Nothing financial is deleted. Void or reverse with a reason, and write the audit entry in the same transaction.
12. Stock cannot go negative without an owner override and a reason.
13. Every record keeps when it happened and when it was entered.
14. Never show an estimate as a count. Never split a whole-farm total between groups.
15. Flock head counts and moves are dated history, never overwritten. Counts are "provisional" until confirmed.
16. Never invent vaccine schedules, doses, withdrawal periods or treatments. Health content needs a named source and stays a draft until the owner approves it with the vet's name.
17. Customers never see production, flock, health, exact stock, money totals, staff or other customers. Workers never see money. Enforce on the server and test it.
18. Our invoice is not a KRA eTIMS tax invoice. Never label it as one.

## Commands
- `npm run dev`: http://localhost:3000 (customers), http://localhost:3000/farm (staff)
- `npm run check`: lint, types, then unit and API tests
- `npm run test:e2e`: browser tests; run `npm run build` first
- `npm run db:migrate:new -- --name what_changed`: make a migration. `npm run db:migrate`: apply them. Never `prisma db push`.
- `npm run demo:load`, `npm run demo:wipe`
- `npm run owner:create`: create the owner, or reset the password (reads `OWNER_*` from `.env`)

Tests empty the database in `TEST_DATABASE_URL`, whose name must end in `_test`.

## Code
- `src/app/(shop)` and `src/views/shop`: customers. `src/app/farm` and `src/views/farm`: staff. `src/server/modules`: API, `/api/shop` and `/api/farm`.
- `src/shared`: rules used by both the browser and the server (zod schemas, farm time, phone numbers). Forms and routes check with the same schema.
- Every route declares `config.access`; see `src/server/middleware/access.ts`. Add it to the table in `tests/api/access.test.ts`.
- Write the audit entry with `audit(tx, req, ...)` inside the same transaction as the change.
- Forms use `components/form` and `useSubmit`; pages load with `useLoad`. One design, sized by the variables at the top of `styles/forms.css`: 56px fields on phones, 42px with a mouse.
- Pages open with `PageHeader`, then `StatTiles`, `Card` and `Task` from `components/page/Page`. Flat colours only: never use gradients.
- Browser imports use `@/`, server imports `@server/`, both use `@shared/`.
- Secrets live only in `.env`. Never use the `neondb` database: it is SmartPOS's live data.
- The full template is in `../Nextjs-code-smartpos-backup`, for reference. Do not copy its payment, sales or permission code; see [docs/audit.md](docs/audit.md).
