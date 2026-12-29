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
| feed_types | `Item` of kind feed | 10 |
| feed_inventory | Worked out from `ItemMovement` | 10 |
| feed_purchases | `GoodsReceived` | 10 |
| feed_consumption | `ItemMovement` of type used, with the group | 10 |
| **Healthcare** | | |
| vaccines | `Product` (source, vet name, approval) | 6 |
| vaccination_schedules | `ScheduleRule`, a draft until approved with the vet's name | 6 |
| vaccination_records, treatments | `Treatment`, `Withdrawal` | 6 |
| **Inventory** | | |
| inventory_items | `Item` (feed, medicine, crates, other supplies) | 10 |
| stock_batches | `ItemBatch` (expiry date) | 10 |
| stock_movements, stock_adjustments | `ItemMovement`. An adjustment is a movement with a reason and an approver | 10 |
| **Procurement** | | |
| suppliers | `Supplier` | 8 |
| goods_received | `GoodsReceived` | 10 |
| purchase_orders, supplier_invoices | `PurchaseOrder`, `SupplierBill` | 11 |
| **Human resources** | | |
| employees | `Staff`, plus people who never sign in | 12 |
| attendance | `Attendance` | 12 |
| salary_structures, payroll, payslips | `PayRate`, `PayRun`, `Payslip` | 12 |
| **Finance** | | |
| payments, customer_payments | `Payment` and `PaymentAllocation` (one pair, so money is never counted twice) | 3 |
| expenses | `Expense` | 8 |
| transactions | `CashMovement`, `DayClose` | 8 |
| accounts, journals, journal_entries | Double-entry books, written automatically from sales, bills and pay | 13 |
| **Sales** | | |
| customers | `Customer` | 1, built |
| sales_orders, sales_items | `Sale`, `SaleLine` | 3 |
| invoices | `Invoice` (not a KRA eTIMS invoice) | 3 |
| **System** | | |
| audit_logs | `AuditEvent` | 1, built |
| settings | `BusinessDetails`, `Price`, `CountingMode` (typed and dated instead of a loose key/value table) | 1, built |
| notifications | `Notification`, first for the vaccination reminders | 6 |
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
