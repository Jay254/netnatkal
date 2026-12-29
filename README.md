# Natnate Limited

Chicken farm management. One Node process serves the Next.js pages and the API (`/api/...`).

## Run it

```bash
npm install
cp .env.example .env     # fill it in; use a new, empty database
npm run db:push          # create the tables
npm run owner:create     # create the owner's account
npm run dev              # http://localhost:3000
```

Production: `npm run build`, then `npm start` or `pm2 startOrReload ecosystem.config.cjs --update-env`. Run one instance.

## Where things are

| Path | What |
| --- | --- |
| `src/app` | Routes, one `page.tsx` per address |
| `src/views` | The screens |
| `src/components`, `src/context`, `src/services`, `src/lib` | Shared browser code |
| `src/styles` | Design system; `login.css` is the sign-in page |
| `src/server` | API: routes in `modules/`, start-up in `server.ts` |
| `prisma/schema.prisma` | Database tables |

Browser code imports with `@/`, server code with `@server/`. Roles: owner, manager, worker.
