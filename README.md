# Netnat & Kal Limited

Egg farm management. Customers use `/`, staff use `/farm`. One Node process serves the Next.js pages and the API (`/api/...`).

## Run it

```bash
npm install
cp .env.example .env     # fill it in; use a new, empty database
npm run db:migrate       # create or update the tables
npm run owner:create     # create the owner's account
npm run demo:load        # optional: demo staff, customer, flock and eggs
npm run dev              # http://localhost:3000
```

Tests: `npm run check`, and `npm run build && npm run test:e2e` for the browser tests.

Production: `npm run build`, `npm run db:migrate`, then `npm start` or `pm2 startOrReload ecosystem.config.cjs --update-env`. Run one instance.

## Where things are

| Path | What |
| --- | --- |
| `src/app/(shop)`, `src/views/shop` | Customer pages |
| `src/app/farm`, `src/views/farm` | Staff pages |
| `src/shared` | Rules the browser and server both use |
| `src/components`, `src/context`, `src/services`, `src/lib` | Shared browser code |
| `src/styles` | Design system; `login.css` is the sign-in page |
| `src/server` | API: routes in `modules/`, start-up in `server.ts` |
| `prisma` | Database tables and migrations |
| `tests` | Unit, API and browser tests |
| `docs` | Plan, decisions, backlog, template audit |

Browser code imports with `@/`, server code with `@server/`, both with `@shared/`. Roles: owner, manager, worker.
