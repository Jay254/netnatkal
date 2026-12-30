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
| 2026-12-29 | Every form is a compact centred card: name and close button on top, small labels, Cancel beside Save. Fields are 42px with a mouse and stay 56px on phones | The owner's chosen design; workers use thumbs | In use |
| 2026-12-29 | The staff side follows SmartPOS's design: Space Grotesk headings and figures, page headers, stat tiles, "Needs attention" tasks, tables with initials, wallet card, paper-cut sign-in. Farm colours, flat fills only, no gradients | The owner's request | In use |
| 2026-12-29 | On phones a page header shows only its button, and the dashboard puts work before figures | The top bar already names the page; workers open the app to record | In use |
| 2026-12-29 | Every SmartPOS page gets a farm version in one go, instead of slice by slice | The owner's request | In use |
| 2026-12-29 | Kitchen screen became Orders, collections and receipts became Sales, students became Customers, the parent portal became customer ordering | Same jobs, farm words | In use |
| 2026-12-29 | "Free to sell" is the stock less paid orders and unexpired reservations | The same crate can't be sold twice | In use |
| 2026-12-29 | An unpaid online order holds eggs for 15 minutes. Once a code is sent, it holds them until staff answer | A late payment must not get lost | In use |
| 2026-12-29 | An online order gets its invoice number when it is paid, not before | Unpaid orders would leave gaps in the numbers | In use |
| 2026-12-29 | Online ordering is closed until the owner enters the Till number in Settings | Customers need somewhere to pay | In use |
| 2026-12-29 | Workers may record supplies used or thrown away, and hand over paid orders. They get no money figures from the server | Domain rule 17 | In use |
| 2026-12-29 | Receiving an order adds to the stores; paying its bill makes one expense | A bill is never paid twice | In use |
| 2026-12-29 | Cancelling a sale records money given back, but the app never sends money | The owner's rule | In use |
| 2026-12-29 | A manager sees reports one day at a time; the owner sees any days up to a year | Section 3 of the plan | In use |
| 2026-12-29 | Charts are plain bars drawn without a chart package. Invoices and reports become PDFs through the browser's print | Two packages fewer to load on phones | In use |
| 2026-12-29 | Photos are kept in the PostgreSQL database, made small on the phone first (under 800 KB) | No new package or service, and the backup of the records holds them too. Move them to file storage if they ever pass a few GB | Built in slice 6 |
| 2026-12-29 | The medicine library starts empty. Names, doses and days come only from the owner, the label or the vet | A made-up dose or withdrawal period can kill birds or harm people | Built in slice 6 |
| 2026-12-29 | Any change to a library entry, its photo or its schedule makes it a draft again | The vet checked what was there before, not the change | Built in slice 6 |
| 2026-12-29 | Held eggs are a second pile beside the store, in the same egg record. Good eggs collected during a withdrawal period never enter the store | The stock then always means eggs that can be sold | Built in slice 6 |
| 2026-12-29 | A withdrawal period ends at midnight after its last whole day. When nobody knows how long it is, eggs are held until the owner enters it | The careful reading of "3 days"; not known is not the same as none. The vet should confirm | Built in slice 6 |
| 2026-12-29 | A treatment entered late moves the eggs collected since then out of the store, and says how many had already left | Someone must be able to warn the buyers | Built in slice 6 |
| 2026-12-29 | With whole-farm counting, all eggs are held unless the treated group's eggs are kept apart. Birds without a laying status count as laying | The owner's rule, and the safe side | Built in slice 6 |
| 2026-12-29 | Warnings (expired, too early, given twice, draft, no expiry date) stop a worker. The owner or manager can go on with a reason. A product that isn't the one due is always refused | Safety first, without locking out a decision the vet agreed to | Built in slice 6 |
| 2026-12-29 | Doses due before reminders were turned on are not asked for. Repeated ones start on that day | Nobody knows yet what the birds had before | Built in slice 6 |
| 2026-12-29 | Every form uses SmartPOS's student form design: icon and name, numbered steps with a progress bar, red star for required, "Optional" on the right, pills and cards, two columns on a computer, buttons fixed below. In the farm's green. This replaces the compact card | The owner's request | In use |
| 2026-12-29 | The Eggs page has a table with one row per day, grouped as collected, went out and store, with totals, pages of ten, a spreadsheet and a print of every row. Store counts and moves to or from the held eggs are one "Corrections" column, so every row adds up | The owner's request | In use |
| 2026-12-29 | The owner's logo replaces the drawn hen mark everywhere, on a white disc because its dark blue ring disappears on green. The first staff page is called Dashboard | The owner's request | In use |
| 2026-12-29 | "Tray" replaces "crate" everywhere people read or type (30 eggs, as before). Forms ask for trays; eggs of a tray that isn't full are added with one tap. The database still keeps whole eggs, and the price column is still `per_crate`, so no record changes | The owner's request. Whole eggs keep every sum exact | In use |
| 2026-12-29 | New Eggs page: the store with its open tray drawn cup by cup, a week of days to tap, one day as start, in, out and end, then the table. The dashboard has a light card instead of the dark panel: the store as stacks of trays drawn to scale, and the two rounds as steps that open the form | The owner's request | In use |
| 2026-12-29 | The 48 demo egg entries were removed from the live database, with a copy in ../backups. The 30 demo sales and their payments followed the same day, then the 4 demo expenses and 4 demo customers, each with a copy. The flock groups stay | The owner's request | Done |
| 2026-12-29 | Fonts in the style of scoutco.ai: Schibsted Grotesk (medium, not bold) for headings and figures, Inter Tight for text, Azeret Mono capitals for small labels, on both the staff and customer sides. That site's own fonts, Px Grotesk and APK Protocol, need a paid licence, so these are the closest free ones. Replaces Inter, Space Grotesk and Gabarito | The owner's request | In use |
| 2026-12-29 | The page is called Eggs collection and is built around one table: any heading sorts, and a day opens in place with its sum and its entries in columns. A strip above it has the store, the two rounds and the buttons. The yolk panel and the week chart are gone | The owner's request | In use |
| 2026-12-29 | Design pass over every page. A page is named once: no top bar on computers, no icon and section above the title. Figures share one panel with hairlines instead of a box each, and on phones three figures are a list. Colour is kept for meaning: red a problem, gold waiting, green done. Tasks and entries are single rows. No dark panels inside pages. The sign-in page is two flat halves. The report's days are in trays | The owner asked for a refined design. The same facts in less height, and nothing that breaks a figure in two | In use |
| 2026-12-29 | The owner's Reports page gives a full Excel workbook, built like the owner's EOC system report: contents, insights, summary, 9 analysis sheets and 21 record sheets, with live formulas, real charts, filters and masked phone numbers. Trays are written 52 14/30. Only the owner can download it, and each download is in the activity log. The manager keeps the simple one-day spreadsheet | The owner's request. It holds every record, so it is not for others | In use |
| 2026-12-29 | The workbook is written by our own small code in `src/server/lib/xlsx`, not a package. ExcelJS has had no release since 4.4.0, brings nine more packages, and can't make real charts | No new dependency to keep safe. Every formula also carries its result, because phones and Excel's Protected View don't calculate | In use |
| 2026-12-30 | The phone app in `../app` is rebuilt for the owner, the manager and farm workers, in Flutter. It uses this server's API and accounts as they are, and leaves out only what the server would refuse each role. It has no offline entry, push alerts, fingerprint sign-in or dark mode | The owner's request. The old ambulance app is kept whole in `../app-machakos-backup` | Built, not tried on a phone yet |
| 2026-12-30 | The server waits up to 15 s for a database connection, tries again if it never got through, and keeps 5 connections open while the app is in use and for 15 minutes after. A write is repeated only when it never reached the database. Pages that can't load ask again by themselves | Opening a connection to Neon in the US took 2 to 26 s from the farm's computer, and Prisma gave up after 5 s. Neon is left to stop after that, because running time is paid for | In use, until the database is closer |
| 2026-12-30 | The company is Netnat & Kal Limited. People see that name everywhere, from one constant in `src/shared/brand.ts`. The database `natnate`, the package and the demo email addresses keep the old name as internal names. The owner changes the business name in Settings too, because invoices and the workbook read it from the database | The old name was wrong. Renaming the database or the package would break the connection and the deployment | In use |
