# The owner's table list, mapped to the plan

The owner sent this list on 2026-12-29. All slices, including 10-14, are in the approved [plan.md](plan.md).

"Worked out" means there is no table to edit: the figure is the sum of dated entries, so it can't disagree with them (domain rules 4 and 15 in [CLAUDE.md](../CLAUDE.md)).

| Owner's table | In this system | Slice |
| --- | --- | --- |
| **Organization and access** | | |
| organizations | `BusinessDetails` (one business) | 1, built |
| farms | One farm only, decided by the owner | Not planned |
| farm_locations | `Place` (house, side, row or pen) | 1, built |
| users | `Staff`, and `CustomerAccount` kept apart | 1, built |
| roles, permissions | Three fixed roles, checked on every server route | 1, built |
| **Livestock** | | |
| flocks | `FlockGroup` | 1, built |
| bird_batches | `FlockBatch` (hatch date, source) | 6 |
| bird_movements, mortality_records | `FlockEvent` (arrival, move, death, cull, head count) | 1, built |
| bird_sales | A sale line that also writes a `FlockEvent` | 14 |
| **Production** | | |
| egg_production, production_records | `Collection` (one table: they record the same thing) | 2, built |
| egg_grading | `grade` on egg movements. Room is left | 14 |
| egg_inventory | Worked out from `EggMovement` | 2, built |
| **Feeds** | | |
| feed_types | `Item` of kind feed | 10, built |
| feed_inventory | Worked out from `ItemMovement` | 10, built |
| feed_purchases | `Purchase` and its lines | 11, built |
| feed_consumption | `ItemMovement` of type used, with the group | 10, built |
| **Healthcare** | | |
| vaccines | `HealthProduct` and `Photo` (source, vet name, approval) | 6, built |
| vaccination_schedules | `HealthRule` for each `FlockBatch`, a draft until approved with the vet's name | 6, built |
| vaccination_records, treatments | `Treatment`; held eggs are `EggMovement` lines | 6, built |
| **Inventory** | | |
| inventory_items | `Item` (feed, medicine, packing, other supplies) | 10, built |
| stock_batches | `ItemBatch` (expiry date) | 10, not built yet |
| stock_movements, stock_adjustments | `ItemMovement`. An adjustment is a count: the difference is worked out | 10, built |
| **Procurement** | | |
| suppliers | `Supplier` | 8, built |
| goods_received | `Purchase` once received, with `ItemMovement` lines | 11, built |
| purchase_orders, supplier_invoices | `Purchase`: one record from order to paid bill | 11, built |
| **Human resources** | | |
| employees | `Staff`, plus people who never sign in | 12 |
| attendance | `Attendance` | 12, built |
| salary_structures, payroll, payslips | `PayRate`, `PayRun`, `Payslip` | 12 |
| **Finance** | | |
| payments, customer_payments | `Payment`, always for one sale until slice 4 brings unmatched Till payments | 3, built |
| expenses | `Expense` | 8, built |
| transactions | Worked out from `Payment` and `Expense`; cash box counts are `CashClose` | 8, built |
| accounts, journals, journal_entries | Double-entry books, written automatically from sales, bills and pay | 13 |
| **Sales** | | |
| customers | `Customer` | 1, built |
| sales_orders, sales_items | `Sale` (eggs only, so it needs no lines) | 3, built |
| invoices | The `Sale` with its number from `NumberSeries` (not a KRA eTIMS invoice) | 3, built |
| **System** | | |
| audit_logs | `AuditEvent` | 1, built |
| settings | `BusinessDetails`, `Price`, `CountingMode` (typed and dated instead of a loose key/value table) | 1, built |
| notifications | Worked out when the dashboard opens, so nothing is stored. Messages to phones (SMS) need a provider | 6, in the app only |
| attachments | `Attachment`, first for product photos | 6 |

## Slices this list added, after slice 9

| Slice | You will be able to |
| --- | --- |
| 10. Feed and stores | Record feed and supplies coming in and used; see days of feed left |
| 11. Buying | Order from a supplier, receive the goods, track unpaid bills |
| 12. Staff pay | Record attendance, work out pay, give payslips |
| 13. Accounts | Double-entry books and a pack for the accountant |
| 14. Birds and grades | Sell old hens; sell graded or cracked eggs at their own price |

## Open choices

- **Order of feed.** It could come right after slice 3b if feed cost matters more than M-Pesa.
- **Payroll rates.** PAYE, NSSF, SHIF and housing levy must come from KRA or an accountant, with dates. They are never guessed.
- **Double-entry books.** Slice 8 already gives income, expenses and profit. Slice 13 is only worth building if the accountant wants journals.
