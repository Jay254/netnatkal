# Decisions

Newest last. The owner approved [plan.md](plan.md), with its recommended answers, on 2026-12-29.

| Date | Decision | Why | Status |
| --- | --- | --- | --- |
| 2026-12-29 | One Node process serves pages and the API | From the template; simple to run on one server | In use |
| 2026-12-29 | The farm uses its own database, `natnate`, never SmartPOS's `neondb` | `neondb` holds live school data | In use |
| 2026-12-29 | Rewrite sales, stock, invoices and M-Pesa instead of adapting them | The template uses decimals, credit and KopoKopo, and has payment holes (see [audit.md](audit.md)) | Approved |
| 2026-12-29 | Staff and customers live in separate tables, routes and sessions | A public sign-up can never become staff | Approved |
| 2026-12-29 | Eggs leave stock at handover; money counts at full payment | The physical count must match the store | Approved |
| 2026-12-29 | Eggs laid during a withdrawal period go to a held pile | They do not become safe when the period ends | Approved, vet to confirm |
| 2026-12-29 | Database-backed sessions in a secure cookie | Turning an account off must work at once | Approved |
| 2026-12-29 | Prisma migrations instead of `db push` | Real records need a safe change history | Approved |
| 2026-12-29 | Typed-in M-Pesa codes move to slice 3; hosting and backups come before real use | Slices 1-3 will be used for real | Approved |
| 2026-12-29 | Offline cash sales wait until slice 9, cash only | Stock and invoice numbers need the server | Approved |
| 2026-12-29 | Bird numbers are never stored. They are worked out by replaying dated head counts, arrivals, moves, deaths and removals | Late entries and cancelled mistakes then correct every later number | Built in slice 1 |
| 2026-12-29 | A place's "laying" status belongs to the birds and follows a move only into an empty place | Group C has laying and young birds in different rows | Built in slice 1 |
| 2026-12-29 | Every API route must say who may use it, or the server doesn't start | A forgotten check can't be released | Built in slice 1 |
| 2026-12-29 | An entry's id is made on the phone; sending it twice saves it once | Lost replies on weak internet | Built in slice 1 |
| 2026-12-29 | Workers may record deaths only; head counts and moves are for the owner and manager | Counts decide every later figure | Built in slice 1 |
| 2026-12-29 | Demo data is marked, can be wiped, and can't be loaded in production | Its passwords are public | Built in slice 1 |
| 2026-12-29 | Cages are drawn as they stand and tapped to record or choose a place | Faster and clearer on a phone than long lists of row names | Built in slice 1 |
| 2026-12-29 | Customers get their own round heading typeface and yolk page; staff keep Inter on green and grey | The two sides must feel clearly different | Built in slice 1 |
| 2026-12-29 | One farm only. Slices 10-14 (feed, buying, staff pay, accounts, birds and grades) join the plan | The owner's answer to the table list in [entities.md](entities.md) | Approved |
| 2026-12-29 | A store count sets the stock from its moment on. The difference is worked out, never typed or stored | A late entry from before the count then corrects the difference, not the stock | Built in slice 2 |
| 2026-12-29 | The first store count is the opening stock | No separate form for the first day | Built in slice 2 |
| 2026-12-29 | Any count that differs from the record needs a reason | Missing eggs must be explained while people remember | Built in slice 2 |
| 2026-12-29 | A worker's gift leaves the stock at once and waits for approval. "Not approved" keeps the eggs out; cancelling puts them back | The eggs really left. Approval is about whether that was right | Built in slice 2 |
| 2026-12-29 | Only the owner can let the stock go below zero, with a reason | Domain rule 12 | Built in slice 2 |
| 2026-12-29 | Counting mode is chosen per whole day and can't change for days that already have collections | Otherwise a whole-farm total would look like a group's | Built in slice 2 |
| 2026-12-29 | Only the owner and manager count the store or cancel entries | Both change every later figure | Built in slice 2 |
