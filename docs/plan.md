# Plan: egg farm management

Status: **approved on 2026-12-29**, with the recommended answers in section 12. Slices 10-14 were added the same day, for **one farm**.

On 2026-12-29 the owner asked for every SmartPOS page to be mirrored for the farm at once, so several slices were built together:

| Slice | State |
| --- | --- |
| 1 Foundations, 2 Eggs | Built |
| 3 Selling | Built: cash and typed-in M-Pesa codes, discounts, invoices, cancelling a sale |
| 3b Go live | **Not started.** Needs a server address and backups |
| 4 M-Pesa prompts | **Not started.** Needs the Till, the store number and a Daraja account |
| 5 Customers | Built with "pay the Till, then type the code". Staff check each code. No automatic prompt until slice 4 |
| 6 Vaccination | Built. The library starts empty: the owner adds real products, and nothing reminds anyone until a vet has checked it |
| 7 Signs and diseases | **Not started** |
| 8 Money and reports | Built: expenses, cash box count, reports for any days up to a year, spreadsheet and print. No photos of receipts, no yearly pack |
| 9 Offline | **Not started** |
| 10 Feed and stores, 11 Buying | Built. No batches or expiry dates yet |
| 12 Staff pay | Attendance only. **Pay is not started:** rates must come from KRA or the accountant |
| 13 Accounts, 14 Birds and grades | **Not started** |

## 1. How it works, in plain words

**Two sides, one system.** Customers use the main address (`/`). Staff use `/farm`. They have different layouts, different sign-ins and different server routes (`/api/shop` and `/api/farm`). Customer accounts are stored in a separate table from staff, so a public sign-up cannot become a staff account even by mistake.

**Eggs are a ledger.** Every egg that comes in or goes out is one line. Stock is the sum of the lines; nobody types a stock figure.

**Eggs leave stock when they are handed over.** A paid online order may wait a day. Its eggs are still in the store, so the physical count must include them. The system shows both: "In the store: 60 trays. Paid, waiting for collection: 8. Reserved: 4. Free to sell: 48."

**Money is counted when a sale is fully paid.** Reports show eggs *paid for* and eggs *handed over*, with the waiting orders explaining the difference.

**Held eggs.** Eggs collected during a medicine withdrawal period go to a "held" pile that cannot be sold. They do not become safe when the period ends, because they were laid during it. They leave by being thrown away, or by an owner override with a reason. This adds one line to your stock formula: *thrown away*.

**One sale record** covers both counter sales and online orders:

```
awaiting payment -> paid -> ready -> collected
       |              |
       +-> cancelled  +-> voided (with a reason)
       +-> expired (reservation ran out)
```

## 2. Data model

Whole numbers only: `eggs` and `shillings` are integers. Records that can be entered on a phone carry an id made on that phone, plus `happenedAt` and `enteredAt`.

| Area | Tables | Notes |
| --- | --- | --- |
| People | `Staff`, `StaffSession`, `Customer`, `CustomerAccount`, `CustomerSession` | A customer can exist without an account (walk-ins with a name) |
| Farm | `FlockGroup`, `FlockBatch`, `Place` (house, side, row), `FlockEvent` | `FlockEvent` is a ledger: opening count, arrival, move, death, cull, recount, start or stop laying. Head counts are sums. Each count is marked provisional or confirmed |
| Eggs | `Collection`, `EggMovement` (built: collected, broken, gift, home use, count) | Movement types when finished: opening, collected, handed over, gift, home use, broken in store, thrown away, returned, count difference, approved adjustment. Each belongs to the *good* or *held* pile |
| Counting mode | `CountingMode` (mode, from date) | Whole farm or per group. A whole-farm total is never split |
| Prices | `Price` (per tray, per loose egg, from when, set by) | Never edited, only replaced |
| Sales | `Sale`, `Reservation`, `Invoice`, `NumberSeries` | The sale stores the price used. Invoice numbers come from a locked counter, so they are never reused |
| Money | `Payment`, `PaymentAllocation`, `Refund`, `CashMovement`, `DayClose` | A payment can exist with no sale (unmatched). `CashMovement` covers opening cash, cash handed over and cash spent |
| M-Pesa | `StkRequest`, `PaymentCallback` | Raw callbacks are saved first, then processed. Only the owner can read them |
| Health | `Product`, `ProductPhoto`, `ScheduleRule`, `Treatment`, `Withdrawal`, `Disease`, `Sign`, `DiseaseSign`, `Observation` | Library entries carry source, approval, vet name and date |
| Business | `Expense`, `Supplier`, `Attachment`, `Setting`, `AuditEntry` | The audit entry is saved in the same transaction as the change |

**Room left for later without building it:** `grade` on eggs (cracked, sizes), a feed ledger shaped like the egg ledger, a delivery field on sales, and an eTIMS number on invoices.

### Rules the database itself enforces

- An M-Pesa receipt number is unique, so a payment can only count once however it arrives.
- An entry's phone-made id is unique, so sending it twice saves it once.
- Anything touching stock first takes a lock, so two people cannot sell the same last tray.
- Eggs, prices and payments cannot be negative or fractional.

## 3. Who can do what

| | Owner | Manager | Worker | Customer |
| --- | --- | --- | --- | --- |
| Record collection, breakage, deaths, signs seen, treatments given | yes | yes | yes | |
| Record a gift | yes | yes | asks, then approved | |
| See egg stock | yes | yes | trays only, no money | "Available / Limited / Sold out" |
| Sell, take payments | yes | yes | no | own orders |
| Hand over an order that is already paid | yes | yes | yes, no prices shown | |
| Match a Till payment, record a refund | yes | yes | no | |
| Change price, void, override stock or withdrawal | yes | no | no | |
| Discount with a reason | yes | yes | no | |
| Mark a typed-in M-Pesa code as verified | yes | no | no | |
| Expenses, end-of-day close | yes | yes | no | |
| Reports with money | yes | daily | no | |
| Approve health content, manage staff, see raw callbacks | yes | no | no | |

Every server route must declare who may use it. A route that declares nothing refuses to start, so a missing check is caught before release, not after. Tests sign in as each role, and as a customer, and try everything they should not reach.

## 4. Screens

### Staff side (`/farm`)

| Screen | Main job | Slice |
| --- | --- | --- |
| Home | Worker: record collection, plus anything due. Manager: today and orders. Owner: dashboard | 1, grows |
| Record collection | Good and broken eggs, trays + loose, under a minute | 2 |
| Broken, given free, home use | One form, three choices | 2 |
| Egg stock | In the store, and every movement behind it. Physical count | 2 |
| Sell | Customer, trays, payment | 3 |
| Sales and invoices | Find, share, void | 3 |
| Orders | Waiting, paid, ready, collected | 5 |
| Payments | Unmatched payments first | 4 |
| Customers | Details and history | 3 |
| Flock | Groups, rows, counts, moves | 1, 6 |
| Health | Due next, library, check before you give it, signs seen | 6, 7 |
| Expenses | Amount, category, receipt photo | 8 |
| Close the day | Expected against counted, for eggs and cash | 8 |
| Reports | Day to year, PDF and CSV | 8 |
| Settings | Price, business details, staff, counting mode | 1 |

**Phone navigation**, at most four buttons and "More":
- Worker: Collect, Broken, Flock, Health
- Manager: Sell, Orders, Eggs, Health, More
- Owner: Dashboard, Sell, Payments, Reports, More

On a laptop the same items sit in the sidebar.

### Customer side (`/`)

| Screen | Main job |
| --- | --- |
| Order eggs | Price, availability, number of trays, total. Visible without signing in |
| Sign in or sign up | Phone number and PIN |
| Pay | M-Pesa prompt, or Till number with "I have paid" and the code |
| Order status | One clear line on where the order is |
| My orders | Past orders, invoices, order again |
| My details and privacy | Name, phone, privacy notice |

## 5. Design direction

- **Shared:** Schibsted Grotesk headings, Inter Tight text, Azeret Mono small labels, one spacing and button system, "52 trays + 14 eggs" everywhere, one warm accent (yolk yellow).
- **Staff side:** deep green frame, white work area, large number keypad and +/- buttons, targets at least 56 px, near-black text for bright light.
- **Customer side:** cream and yolk, the hen, no side menu, one column, one main button per screen. Nobody should mistake one side for the other.
- **Red means a real problem.** Every state also has an icon and a word.
- **Charts** only where they answer a question: "Are we collecting fewer eggs than last week?", "Where did the eggs go?", "Cash or M-Pesa?"
- Every screen is designed empty, loading, failed, offline and saved.
- Everybody signs in at `/login`. A 6-number PIN is a customer, anything longer is staff; each goes to their own side. The accounts, cookies and server routes stay separate.

## 6. M-Pesa

Safaricom's own pages could not be opened by our tools, so this comes from a **public copy** of the Daraja documentation. We must check it against the live portal before slice 4 is written.

| Question | What the copy says |
| --- | --- |
| STK Push for a Till | `BusinessShortCode` = the store or head-office number used at Go Live. `PartyB` = the Till number. `TransactionType` = `CustomerBuyGoodsOnline`. The password is built from the same store or head-office number |
| Direct Till payments | Register a confirmation address once. In live use it is a one-time call; changing it means deleting it on the portal first |
| Address wording | HTTPS, and must not contain words such as "mpesa", "safaricom" or "query" |
| Phone numbers | Masked in confirmations (`25470****149`), so matching cannot rely on them |
| Results | 0 paid, 1032 cancelled, 2001 wrong PIN, 1037 phone not reached. Insufficient funds is 1 according to other sources |
| Checking a payment | STK query by request id; Transaction Status by receipt number |
| Forged callbacks | The copy describes no signature on callbacks, so we never trust one alone |

**Two things could delay the Till.** The copied docs say getting into the M-Pesa organisation portal, which Go Live needs, requires the Till to **settle to a bank through a Head Office application**. Ask Safaricom now: M-PESABusiness@Safaricom.co.ke. You also need the **store number**, not only the Till number.

**How a payment is confirmed**

1. Save the raw message. Reply to Safaricom at once.
2. STK: find our own request, then ask Daraja whether it was paid. The amount is the one *we* requested.
3. Direct Till payment: check the receipt with Transaction Status. Until that answers, it shows as "not verified" and completes nothing by itself.
4. The receipt number is unique, so an STK payment that also appears as a Till payment is one payment.
5. If the query says paid but the receipt number has not arrived, the sale completes and the number is filled in later.
6. An underpayment stays waiting. An overpayment is flagged for a refund.

**Till orders need longer than 15 minutes of thought.** The default stands, but once a customer submits an M-Pesa code, the eggs stay reserved until staff resolve it.

## 7. Weak internet

**Saves on the phone and sends later:** collections, breakages, home use, deaths, signs seen, treatments given. A badge shows "3 waiting to send".

**Needs a connection:** STK Push, online orders, voids, prices, matching payments.

**Cash sales offline: my recommendation is yes, but only from slice 9, cash only, for the owner and manager.** Before that, note the sale on paper and enter it late with the real time. Reasons:

- The phone cannot know the latest stock or reserve eggs, so two phones could sell the same tray.
- Invoice numbers come from the server. An offline sale shows "receipt number to follow".

**If stock conflicts when a phone reconnects:** the sale is accepted, because the eggs have physically gone. If that makes stock negative or eats into a customer's paid order, the owner gets a "needs attention" item to explain or correct. Records of real events are never silently rejected.

## 8. Customer sign-in

| Option | Cost | Good | Bad |
| --- | --- | --- | --- |
| **Phone + 6-digit PIN (recommended)** | Free | Works today, familiar | We don't prove the phone is theirs. Forgotten PINs go through staff |
| SMS code | Roughly KES 0.50-1.20 a message, plus a sender name at roughly KES 6,500-15,000 | Proves the phone, nothing to remember | Needs an SMS account |
| WhatsApp code | Roughly USD 0.004 a message | Cheap | Needs Meta business approval |

Prices are from 2026 vendor and comparison pages that disagree with each other; get a quote before choosing.

Because a phone number is not proven, a new account starts empty. Staff link it to an existing customer's history after checking who they are. SMS codes can be added later without changing accounts.

## 9. New packages I need your yes on

| Package | Why |
| --- | --- |
| `zod` | One set of input checks used by both phone and server |
| `vitest`, `@playwright/test`, `eslint` | Tests and lint (development only) |
| `jspdf`, `recharts` | PDF invoices and charts. Both were in the template |
| `idb` | Saves entries on the phone while offline |
| `@aws-sdk/client-s3`, `@fastify/multipart` | Private photo and backup storage. Both were in the template |

Also: switch from `db:push` to Prisma **migrations**, so changes to real data are recorded and reversible. The database stays PostgreSQL.

## 10. Build order

Your order, with three changes marked **(moved)** so slices 1-3 are safe for real use.

| Slice | You will be able to | Done when |
| --- | --- | --- |
| 1. Foundations | Sign in as each role, add staff, set up groups and rows, set the price and business details | Access tests pass for all four roles; demo data loads and wipes |
| 2. Eggs | Record collections, breakages, gifts; count the store | Stock always equals its movements; same entry sent twice counts once |
| 3. Selling | Sell for cash **or a typed-in M-Pesa code (moved from 4)**, share an invoice, void | No release without full payment; numbers never repeat |
| 3b. Go live | Use it for real: **own server address, own database, nightly backup and a practised restore (moved from the end)**, and a simple day summary | A backup is restored into an empty database and matches |
| 4. M-Pesa | STK Push, Till payments, unmatched list, in the sandbox | Repeated, late, forged and ambiguous payments all handled in tests |
| 5. Customers | Order and pay from their own phone | A customer cannot reach another's order or any farm data |
| 6. Flock and vaccination | Batches, schedule, library, check before giving, withdrawal | Wrong, early and expired products are stopped |
| 7. Signs and diseases | Symptom checker, library, observations | Works offline; nothing unapproved gives instructions |
| 8. Money and reports | Expenses, close the day, dashboard, all periods, yearly pack | Report totals match the sales and egg ledgers |
| 9. Offline | Everything in section 7, tried on a real phone | Airplane-mode test passes |
| 10. Feed and stores | Record feed and supplies coming in and used; see days of feed left | Stock always equals its movements |
| 11. Buying | Order from a supplier, receive goods, track unpaid bills | A bill is never paid twice |
| 12. Staff pay | Record attendance, work out pay, give payslips | Rates come from KRA or the accountant, with dates |
| 13. Accounts | Double-entry books and a pack for the accountant | Books balance and match slice 8's reports |
| 14. Birds and grades | Sell old hens; sell graded or cracked eggs at their own price | Bird and egg records stay correct after a sale |
| Later | Version 2 ideas in [backlog.md](backlog.md), one at a time | |

Withdrawal warnings work only for medicines that are recorded on the Health page. **Tell staff to record every treatment on the day it is given.**

## 11. Defaults I am using

| # | Question | Default used |
| --- | --- | --- |
| 1 | Till live? | No. Sandbox, with cash and typed-in codes |
| 2 | Collect or deliver? | Collect from the farm |
| 3 | Same price for all? | Yes, discounts with a reason |
| 4 | Customer sign-in | Phone + PIN (section 8) |
| 5 | Workers see money? | No |
| 6 | Staff | 1 owner, 1 manager, 2 workers |
| 7 | Hens per group and row | Your provisional counts, marked provisional |
| 8 | Ages and past vaccines | Unknown. Reminders stay off |
| 9 | Vet | Not named. All health content stays a draft |
| 10 | Collections a day | Two |
| 11 | Cracked or graded eggs | Not sold separately. Room left |
| 12 | Old records | None. Start from opening balances |

Added by me: "Limited" shows below 5 free trays; a paid order not collected in 3 days is flagged to staff, never cancelled by itself; the vaccination warning starts 7 days ahead.

## 12. Questions

### They change the design, so please answer before slice 1

1. **Who sells when the owner and manager are both away?** Workers cannot see money, so they cannot sell. *Recommended: nobody. Workers can hand over orders already paid for.*
2. **What does one loose egg cost?** KES 420 / 30 is exactly KES 14, but KES 430 would not divide evenly. *Recommended: a separate loose-egg price, KES 14 today.*
3. **May workers record eggs given free?** *Recommended: yes. The eggs leave stock at once, and the owner or manager approves it after.*
4. **What happens to eggs collected during a withdrawal period?** *Recommended: held apart, then thrown away. Your vet should confirm.*
5. **Is phone + PIN fine for customers?** *Recommended: yes.*
6. **Where will it run?** M-Pesa needs a public HTTPS address. *Recommended: a small server in Europe or Kenya, your own domain, and a separate Neon project close to it.*

### Needed later

| When | What |
| --- | --- |
| Slice 1 | Does "4 rows on either side" mean 8 rows for Group A and 8 for Group B? Does Group C have 4 in total? |
| Slice 3 | Business name, phone and KRA PIN for invoices |
| Go live | Eggs in the store and cash in hand on the first day |
| Slice 4 | Till number, store number, and who opens the Daraja account |
| Slice 6 | Hatch date and source of each batch, vaccines already given, vet's name, photos of the products you buy |

## 13. For you to check with others

- **KRA or an accountant:** eTIMS duties, income tax, and that eggs are VAT exempt for you. Our invoice is not an eTIMS tax invoice.
- **Data protection:** your duties under Kenya's Data Protection Act, including whether you must register with the regulator.
- **Vet or county vet office:** vaccine schedule, withdrawal periods, and which diseases must be reported.
