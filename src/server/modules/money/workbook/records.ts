import type { EggMovementType, FlockEventType, GivingMethod, ItemKind, ItemMovementType, Laying } from '@prisma/client';
import { at } from '@server/lib/xlsx/xlsx';
import type { Due } from '@shared/health';
import { withdrawalEnd } from '@shared/health';
import { placeInHouse, placeName } from '@shared/places';
import { invoiceNo, orderNo, shownStatus, type ShownStatus } from '@shared/sales';
import { addDays } from '@shared/time';
import type { ReportData } from './load';
import { LOG_ROWS } from './load';
import { calc, dateOnly, dayNumber, dayOf, hourOf, maskEmail, maskPhone, moment, negative, trays, weekday, type Records, type Report, type Tone } from './parts';

/* The record sheets: what was written down, one row each. Everything else in the workbook is added up from these. */

export const EGGS: Record<Exclude<EggMovementType, 'count'>, string> = { collected: 'Collected', sold: 'Sold', returned: 'Came back', broken: 'Broken in the store', gift: 'Given free', home_use: 'Home use', held: 'Moved to held', released: 'Put back from held', thrown_away: 'Held eggs thrown away' };
export const SALE_STATUS: Record<ShownStatus, string> = { awaiting_payment: 'Not paid yet', checking: 'Code to check', expired: 'Ran out of time', paid: 'Paid, to pack', ready: 'Ready to collect', collected: 'Collected', cancelled: 'Cancelled', voided: 'Money given back' };
export const METHODS = { cash: 'Cash', mpesa: 'M-Pesa' };
export const PAID_FROM = { cash: 'Cash box', mpesa: 'M-Pesa', bank: 'Bank' };
export const CHANNELS = { counter: 'At the farm', online: 'Online' };
export const BUYERS = { individual: 'Person', shop: 'Shop', hotel: 'Hotel', reseller: 'Reseller' };
export const LAYING: Record<Laying, string> = { laying: 'Laying', not_laying: 'Not laying yet', stopped: 'Stopped laying' };
const FLOCK: Record<FlockEventType, string> = { count: 'Head count', arrival: 'Arrived', move: 'Moved', death: 'Died', cull: 'Culled', status: 'Laying changed' };
export const STOCK: Record<ItemMovementType, string> = { received: 'Received', used: 'Used', wasted: 'Thrown away', count: 'Counted' };
export const KINDS: Record<ItemKind, string> = { feed: 'Feed', medicine: 'Medicine', packaging: 'Packaging', other: 'Other' };
export const DUE: Record<Due['state'], string> = { overdue: 'Overdue', today: 'Due today', soon: 'Due this week', upcoming: 'Later', done: 'Done', skipped: 'Before reminders began', no_age: 'Hatch date needed', off: 'Reminders off' };
const GIVEN: Record<GivingMethod, string> = { drinking_water: 'In the drinking water', eye_drop: 'Eye drop', injection: 'Injection', spray: 'Spray', wing_stab: 'Wing stab', feed: 'In the feed', other: 'Another way' };
const ROLES = { owner: 'Owner', manager: 'Manager', worker: 'Worker' };
const yes = (b: boolean) => (b ? 'Yes' : 'No');
const by = (p: { name: string } | null) => p?.name ?? null;
const IN_SUMS: Record<string, Tone> = { No: 'quiet', Earlier: 'quiet' };
const inSums = { head: 'In the sums', width: 10, tones: IN_SUMS };
/** A phone number someone typed into a sentence. */
const hidePhones = (s: string | null) => s && s.replace(/(?:\+?254|0)[17]\d{2}[ -]?\d{3}[ -]?\d{3}/g, (p) => maskPhone(p)!);

export function writeRecords(report: Report, d: ReportData) {
  const { gte, lt } = d.during;
  const inDays = (t: Date | null) => t !== null && t >= gte && t < lt;
  const now = new Date();

  const eggs = report.records('Egg Records', 'EggRecords', 'Egg Records', 'Every collection, sale, breakage, gift and count of eggs', 'Eggs into the store are plus, eggs out are minus.', [
    { head: 'When', width: 18, kind: 'moment', value: (e) => moment(e.happenedAt) },
    { head: 'Day', width: 13, kind: 'day', value: (e) => dayOf(e.happenedAt) },
    { head: 'Weekday', width: 10, value: (e) => weekday(dayOf(e.happenedAt)!) },
    { head: 'Hour', width: 7, kind: 'number', value: (e) => hourOf(e.happenedAt) },
    { head: 'What', width: 22, value: (e) => (e.type === 'count' ? (e.first ? 'First count' : 'Store counted') : EGGS[e.type]) },
    { head: 'Round', width: 11, value: (e) => e.collection && (e.collection.session === 'morning' ? 'Morning' : 'Afternoon') },
    { head: 'Eggs', width: 10, kind: 'number', value: (e) => e.change },
    { head: 'Trays', width: 13, kind: 'trays', value: (e, r) => (e.change === null ? null : trays({ f: at(r, 7), v: e.change })) },
    { head: 'Held eggs', width: 10, kind: 'number', value: (e) => e.held },
    { head: 'Broken when collecting', width: 14, kind: 'number', value: (e) => e.collection?.broken ?? null },
    { head: 'Eggs counted', width: 10, kind: 'number', value: (e) => e.counted },
    { head: 'Eggs in store after', width: 12, kind: 'number', value: (e) => e.after },
    { head: 'Group', width: 18, value: (e) => by(e.collection?.group ?? null) },
    { head: 'Place', width: 26, value: (e) => (e.collection?.place ? placeName(e.collection.place) : null) },
    { head: 'Collected by', width: 18, value: (e) => by(e.collection?.collectedBy ?? null) },
    { head: 'Entered by', width: 18, value: (e) => by(e.enteredBy) },
    { head: 'Details', width: 38, kind: 'long', value: (e) => [e.sale && `${e.sale.customerName}, ${invoiceNo(e.sale.number)}`, e.recipient && `To ${e.recipient}`, e.reason, e.note, e.voidedAt && `Cancelled: ${e.voidReason ?? 'no reason'}`].filter(Boolean).join('. ') || null },
    { head: 'Approval', width: 12, tones: { Waiting: 'wait', Declined: 'bad', Approved: 'good' }, value: (e) => (e.voidedAt ? null : e.approval && { pending: 'Waiting', approved: 'Approved', declined: 'Declined' }[e.approval]) },
    { ...inSums, value: (e) => yes(!e.voidedAt) },
    { head: 'Demo', width: 8, value: (e) => (e.demo ? 'Yes' : null) },
  ], d.eggs);

  const numbers = new Map(d.customers.map((c, i) => [c.id, `C${String(i + 1).padStart(3, '0')}`]));
  const sales = report.records('Sales', 'Sales', 'Sales', 'Every sale and order, with eggs, price and total', 'Sales paid in these days, and older ones that still need someone.', [
    { head: 'Invoice', width: 13, value: (s) => (s.number === null ? 'No number' : invoiceNo(s.number)) },
    { head: 'Made', width: 18, kind: 'moment', value: (s) => moment(s.happenedAt) },
    { head: 'Paid', width: 18, kind: 'moment', value: (s) => moment(s.paidAt) },
    { head: 'Weekday', width: 10, value: (s) => s.paidAt && weekday(dayOf(s.paidAt)!) },
    { head: 'Hour', width: 7, kind: 'number', value: (s) => s.paidAt && hourOf(s.paidAt) },
    { head: 'Customer no.', width: 11, value: (s) => (s.customerId ? numbers.get(s.customerId) ?? null : 'Walk-in') },
    { head: 'Customer', width: 26, value: (s) => s.customerName },
    { head: 'Kind of customer', width: 13, value: (s) => (s.customer ? BUYERS[s.customer.type] : 'Not on the list') },
    { head: 'Sold', width: 12, value: (s) => CHANNELS[s.channel] },
    { head: 'Status', width: 17, tones: { 'Not paid yet': 'wait', 'Code to check': 'wait', 'Paid, to pack': 'wait', 'Ready to collect': 'good', Collected: 'good', Cancelled: 'quiet', 'Ran out of time': 'quiet', 'Money given back': 'quiet' }, value: (s) => SALE_STATUS[shownStatus(s, now)] },
    { head: 'Eggs', width: 9, kind: 'number', value: (s) => s.eggs },
    { head: 'Trays', width: 12, kind: 'trays', value: (s, r) => trays({ f: at(r, 11), v: s.eggs }) },
    { head: 'Price of a tray', width: 10, kind: 'kes', value: (s) => s.perCrate },
    { head: 'Price of one egg', width: 10, kind: 'kes', value: (s) => s.perLooseEgg },
    { head: 'Discount KES', width: 11, kind: 'kes', value: (s) => s.discount },
    { head: 'Total KES', width: 12, kind: 'kes', value: (s) => s.total },
    { head: 'Paid with', width: 16, value: (s) => [...new Set(s.payments.map((p) => METHODS[p.method]))].join(' and ') || null },
    { head: 'Handed over', width: 18, kind: 'moment', value: (s) => moment(s.collectedAt) },
    { head: 'Entered by', width: 18, value: (s) => by(s.enteredBy) ?? (s.channel === 'online' ? 'The customer' : null) },
    { head: 'Details', width: 36, kind: 'long', value: (s) => [s.discountReason && `Discount: ${s.discountReason}`, s.note, s.endReason].filter(Boolean).join('. ') || null },
    { ...inSums, value: (s) => (s.status === 'voided' || !s.paidAt ? 'No' : inDays(s.paidAt) ? 'Yes' : 'Earlier') },
    { head: 'Demo', width: 8, value: (s) => (s.demo ? 'Yes' : null) },
  ], d.sales);

  const payments = report.records('Payments', 'Payments', 'Payments', 'Cash and M-Pesa received, and money given back', 'Older M-Pesa payments nobody has checked are listed too.', [
    { head: 'Received', width: 18, kind: 'moment', value: (p) => moment(p.receivedAt) },
    { head: 'Day', width: 13, kind: 'day', value: (p) => dayOf(p.receivedAt) },
    { head: 'Invoice', width: 13, value: (p) => (p.sale.number === null ? 'No number' : invoiceNo(p.sale.number)) },
    { head: 'Customer', width: 26, value: (p) => p.sale.customerName },
    { head: 'Paid with', width: 11, value: (p) => METHODS[p.method] },
    { head: 'Amount KES', width: 13, kind: 'kes', value: (p) => p.amount },
    { head: 'M-Pesa code', width: 15, value: (p) => p.code },
    { head: 'Checked', width: 13, tones: { Waiting: 'wait', Checked: 'good' }, value: (p) => (p.method === 'cash' ? 'Not needed' : p.verifiedAt ? 'Checked' : p.refundedAt ? 'Given back' : 'Waiting') },
    { head: 'Checked by', width: 18, value: (p) => by(p.verifiedBy) },
    { head: 'Given back on', width: 13, kind: 'day', value: (p) => dayOf(p.refundedAt) },
    { head: 'Entered by', width: 18, value: (p) => by(p.enteredBy) },
    { head: 'Demo', width: 8, value: (p) => (p.sale.demo ? 'Yes' : null) },
  ], d.payments);

  const expenses = report.records('Expenses', 'Expenses', 'Expenses', 'Money spent, with what for and paid from where', 'Cancelled ones stay listed but are not added up.', [
    { head: 'Day', width: 13, kind: 'day', value: (e) => dayOf(e.happenedAt) },
    { head: 'Category', width: 20, value: (e) => e.category.trim() },
    { head: 'What', width: 38, kind: 'long', value: (e) => e.what },
    { head: 'Supplier', width: 24, value: (e) => by(e.supplier) },
    { head: 'Paid from', width: 12, value: (e) => PAID_FROM[e.paidFrom] },
    { head: 'Amount KES', width: 13, kind: 'kes', value: (e) => e.amount },
    { head: 'For order', width: 11, value: (e) => (e.purchase ? orderNo(e.purchase.number) : null) },
    { head: 'Entered by', width: 18, value: (e) => by(e.enteredBy) },
    { head: 'Why cancelled', width: 24, kind: 'long', value: (e) => (e.voidedAt ? e.voidReason ?? 'No reason given' : null) },
    { ...inSums, value: (e) => yes(!e.voidedAt) },
    { head: 'Demo', width: 8, value: (e) => (e.demo ? 'Yes' : null) },
  ], d.expenses);

  const closes = report.records('Cash Closes', 'CashCloses', 'Cash Closes', 'Each time the cash box was counted, and what was missing or over', 'A minus means less cash was in the box than the records say.', [
    { head: 'Closed', width: 18, kind: 'moment', value: (c) => moment(c.closedAt) },
    { head: 'At the start', width: 12, kind: 'kes', value: (c) => c.opening },
    { head: 'Cash in', width: 12, kind: 'kes', value: (c) => c.cashIn },
    { head: 'Given back', width: 12, kind: 'kes', value: (c) => c.refunds },
    { head: 'Spent', width: 12, kind: 'kes', value: (c) => c.spent },
    { head: 'Should be there', width: 12, kind: 'kes', value: (c, r) => calc(`${at(r, 2)}+${at(r, 3)}-${at(r, 4)}-${at(r, 5)}`, () => c.opening + c.cashIn - c.refunds - c.spent) },
    { head: 'Was there', width: 12, kind: 'kes', value: (c) => c.counted },
    { head: 'Difference', width: 12, kind: 'kes', value: (c, r) => calc(`${at(r, 7)}-${at(r, 6)}`, () => c.counted - (c.opening + c.cashIn - c.refunds - c.spent)) },
    { head: 'Taken out', width: 12, kind: 'kes', value: (c) => c.takenOut },
    { head: 'Left in the box', width: 12, kind: 'kes', value: (c, r) => calc(`${at(r, 7)}-${at(r, 9)}`, () => c.counted - c.takenOut) },
    { head: 'Closed by', width: 18, value: (c) => by(c.closedBy) },
    { head: 'Note', width: 34, kind: 'long', value: (c) => c.note },
  ], d.closes);

  const customers = report.records('Customers', 'Customers', 'Customers', 'Everyone on the customer list and what they bought in these days', 'Phone numbers are masked. The full number is in the app.', [
    { head: 'Customer no.', width: 12, value: (c) => numbers.get(c.id)! },
    { head: 'Name', width: 28, value: (c) => c.name },
    { head: 'Kind', width: 12, value: (c) => BUYERS[c.type] },
    { head: 'Phone (masked)', width: 16, value: (c) => maskPhone(c.phone) },
    { head: 'Online account', width: 12, value: (c) => yes(c.account?.active ?? false) },
    { head: 'On the list since', width: 14, kind: 'day', value: (c) => dayOf(c.createdAt) },
    { head: 'Sales', width: 9, kind: 'number', value: (c, r) => sales.tally({ 'Customer no.': { same: { f: at(r, 1), v: numbers.get(c.id)! } }, 'In the sums': 'Yes' }) },
    { head: 'Trays', width: 13, kind: 'trays', value: (c, r) => trays(sales.sum('Eggs', { 'Customer no.': { same: { f: at(r, 1), v: numbers.get(c.id)! } }, 'In the sums': 'Yes' })) },
    { head: 'Bought KES', width: 13, kind: 'kes', value: (c, r) => sales.sum('Total KES', { 'Customer no.': { same: { f: at(r, 1), v: numbers.get(c.id)! } }, 'In the sums': 'Yes' }) },
    { head: 'Demo', width: 8, value: (c) => (c.demo ? 'Yes' : null) },
  ], d.customers);

  const birds = report.records('Birds by Place', 'BirdsByPlace', 'Birds by Place', 'Where the birds are now, place by place', 'As it is now, worked out from the flock records.', [
    { head: 'Group', width: 22, value: (b) => b.group.name },
    { head: 'House', width: 24, value: (b) => b.place.house },
    { head: 'Place', width: 24, value: (b) => placeInHouse(b.place) },
    { head: 'Birds', width: 10, kind: 'number', value: (b) => b.birds },
    { head: 'Laying', width: 17, tones: { Laying: 'good', 'Not known': 'wait' }, value: (b) => (b.laying ? LAYING[b.laying] : 'Not known') },
    { head: 'Head count', width: 16, tones: { 'Not confirmed': 'wait' }, value: (b) => (!b.countedAt ? 'Never counted' : b.provisional ? 'Not confirmed' : 'Confirmed') },
    { head: 'Last counted', width: 14, kind: 'day', value: (b) => dayOf(b.countedAt) },
    { head: 'Demo', width: 8, value: (b) => (b.group.demo ? 'Yes' : null) },
  ], d.birds);

  const flock = report.records('Flock Records', 'FlockRecords', 'Flock Records', 'Counts, arrivals, moves, deaths and culls', 'What was written down about the birds in these days.', [
    { head: 'When', width: 18, kind: 'moment', value: (e) => moment(e.happenedAt) },
    { head: 'Group', width: 22, value: (e) => e.group.name },
    { head: 'What', width: 17, value: (e) => FLOCK[e.type] },
    { head: 'Birds', width: 10, kind: 'number', value: (e) => e.birds },
    { head: 'Laying', width: 17, value: (e) => e.laying && LAYING[e.laying] },
    { head: 'Place', width: 32, value: (e) => placeName(e.place) },
    { head: 'Moved to', width: 32, value: (e) => e.toPlace && placeName(e.toPlace) },
    { head: 'Entered by', width: 18, value: (e) => by(e.enteredBy) },
    { head: 'Details', width: 34, kind: 'long', value: (e) => [e.note, e.voidedAt && `Cancelled: ${e.voidReason ?? 'no reason'}`].filter(Boolean).join('. ') || null },
    { ...inSums, value: (e) => yes(!e.voidedAt) },
  ], d.flockEvents);

  const batches = report.records('Batches', 'Batches', 'Batches', 'Birds that hatched together, for the vaccine reminders', 'Hatch dates marked "a guess" should be checked.', [
    { head: 'Batch', width: 24, value: (b) => b.name },
    { head: 'Group', width: 22, value: (b) => b.group.name },
    { head: 'Hatched on', width: 14, kind: 'day', value: (b) => dateOnly(b.hatchedOn) },
    { head: 'Hatch date is', width: 14, tones: { 'A guess': 'wait', 'Not known': 'wait' }, value: (b) => (!b.hatchedOn ? 'Not known' : b.hatchGuess ? 'A guess' : 'Known') },
    { head: 'Arrived on', width: 14, kind: 'day', value: (b) => dateOnly(b.arrivedOn) },
    { head: 'From', width: 24, value: (b) => b.source },
    { head: 'Reminders from', width: 14, kind: 'day', value: (b) => dateOnly(b.remindersFrom) },
    { head: 'In use', width: 9, value: (b) => yes(b.active) },
    { head: 'Note', width: 34, kind: 'long', value: (b) => b.note },
  ], d.batches);

  const products = report.records('Vaccines & Medicines', 'Medicines', 'Vaccines & Medicines', 'The list the farm keeps, and which ones a vet has checked', 'Exactly as typed in by the farm. Follow the label and the vet.', [
    { head: 'Name', width: 28, value: (p) => p.name },
    { head: 'Kind', width: 11, value: (p) => (p.kind === 'vaccine' ? 'Vaccine' : 'Medicine') },
    { head: 'Checked by a vet', width: 16, tones: { Yes: 'good', 'No, a draft': 'wait' }, value: (p) => (p.approvedAt ? 'Yes' : 'No, a draft') },
    { head: 'Vet', width: 22, value: (p) => p.vetName },
    { head: 'Vet checked on', width: 14, kind: 'day', value: (p) => dateOnly(p.vetDate) },
    { head: 'For', width: 28, kind: 'long', value: (p) => p.protects },
    { head: 'How it is given', width: 20, value: (p) => p.method && GIVEN[p.method] },
    { head: 'Dose', width: 26, kind: 'long', value: (p) => p.dose },
    { head: 'Withdrawal days', width: 12, kind: 'number', value: (p) => p.withdrawalDays },
    { head: 'Where this is from', width: 28, kind: 'long', value: (p) => p.source },
    { head: 'In use', width: 9, value: (p) => yes(p.active) },
  ], d.products);

  const due = report.records('Dose Schedule', 'DoseSchedule', 'Dose Schedule', 'Which batch is due for what, and when', `Only vaccines and medicines a vet has checked. As it stands on ${d.today.split('-').reverse().join('/')}.`, [
    { head: 'Batch', width: 24, value: (x) => x.batch.name },
    { head: 'Group', width: 22, value: (x) => x.batch.group.name },
    { head: 'Vaccine or medicine', width: 28, value: (x) => x.product.name },
    { head: 'Stands at', width: 24, tones: { Overdue: 'bad', 'Due today': 'wait', 'Due this week': 'wait', 'Hatch date needed': 'wait', Done: 'good' }, value: (x) => DUE[x.state] },
    { head: 'Due on', width: 14, kind: 'day', value: (x) => (x.day ? dayNumber(x.day) : null) },
    { head: 'Note', width: 34, kind: 'long', value: (x) => x.rule.note },
  ], d.due);

  const treatments = report.records('Treatments', 'Treatments', 'Treatments', 'Every vaccine and medicine given, with batch number and expiry', 'Eggs are held until the end of the withdrawal period.', [
    { head: 'Given', width: 18, kind: 'moment', value: (t) => moment(t.happenedAt) },
    { head: 'Vaccine or medicine', width: 28, value: (t) => t.product.name },
    { head: 'Batch', width: 22, value: (t) => t.batch.name },
    { head: 'Group', width: 20, value: (t) => t.batch.group.name },
    { head: 'Birds', width: 9, kind: 'number', value: (t) => t.birds },
    { head: 'Dose', width: 22, kind: 'long', value: (t) => t.dose },
    { head: 'How', width: 20, value: (t) => t.method && GIVEN[t.method] },
    { head: 'Lot number', width: 15, value: (t) => t.lotNumber },
    { head: 'Expires', width: 13, kind: 'day', value: (t) => dateOnly(t.expiresOn) },
    { head: 'Withdrawal days', width: 12, kind: 'number', value: (t) => t.withdrawalDays },
    { head: 'Eggs may be sold from', width: 18, kind: 'moment', value: (t) => moment(withdrawalEnd(t.happenedAt, t.withdrawalDays)) },
    { head: 'Given by', width: 18, value: (t) => (t.givenBy ?? t.enteredBy).name },
    { head: 'Details', width: 34, kind: 'long', value: (t) => [t.overrideReason && `Given in spite of a warning: ${t.overrideReason}`, t.note, t.voidedAt && `Cancelled: ${t.voidReason ?? 'no reason'}`].filter(Boolean).join('. ') || null },
    { ...inSums, value: (t) => yes(!t.voidedAt) },
  ], d.treatments);

  const moves = report.records('Stock Records', 'StockRecords', 'Stock Records', 'Feed, medicine and other things received, used and counted', 'What came in is plus, what was used is minus.', [
    { head: 'When', width: 18, kind: 'moment', value: (m) => moment(m.happenedAt) },
    { head: 'Item', width: 28, value: (m) => m.item.name },
    { head: 'What', width: 14, value: (m) => STOCK[m.type] },
    { head: 'How much', width: 11, kind: 'number', value: (m) => m.quantity },
    { head: 'Counted', width: 11, kind: 'number', value: (m) => m.counted },
    { head: 'Unit', width: 10, value: (m) => m.item.unit },
    { head: 'For group', width: 20, value: (m) => by(m.group) },
    { head: 'From order', width: 11, value: (m) => (m.purchase ? orderNo(m.purchase.number) : null) },
    { head: 'Entered by', width: 18, value: (m) => by(m.enteredBy) },
    { head: 'Details', width: 34, kind: 'long', value: (m) => [m.note, m.voidedAt && `Cancelled: ${m.voidReason ?? 'no reason'}`].filter(Boolean).join('. ') || null },
    { ...inSums, value: (m) => yes(!m.voidedAt) },
    { head: 'Demo', width: 8, value: (m) => (m.demo ? 'Yes' : null) },
  ], d.stockMoves);

  const moved = (what: string) => (i: { name: string }, r: number) => moves.sum('How much', { Item: { same: { f: at(r, 1), v: i.name } }, What: what, 'In the sums': 'Yes' });
  const items = report.records('Stock Items', 'StockItems', 'Stock Items', 'What is in the stores now, and what is running low', 'Stock is as it is now. In and out are for these days.', [
    { head: 'Item', width: 30, value: (i) => i.name },
    { head: 'Kind', width: 13, value: (i) => KINDS[i.kind] },
    { head: 'Unit', width: 10, value: (i) => i.unit },
    { head: 'In stock now', width: 12, kind: 'number', value: (i) => i.stock },
    { head: 'Warn at', width: 10, kind: 'number', value: (i) => i.lowAt },
    { head: 'Status', width: 13, tones: { Low: 'bad', Enough: 'good', 'Not in use': 'quiet' }, value: (i, r) => ({ f: `IF(${at(r, 9)}="No","Not in use",IF(${at(r, 5)}="","No limit set",IF(${at(r, 4)}<=${at(r, 5)},"Low","Enough")))`, v: !i.active ? 'Not in use' : i.lowAt === null ? 'No limit set' : i.stock <= i.lowAt ? 'Low' : 'Enough' }) },
    { head: 'Received', width: 11, kind: 'number', value: moved('Received') },
    { head: 'Used', width: 11, kind: 'number', value: (i, r) => negative(moved('Used')(i, r)) },
    { head: 'In use', width: 9, value: (i) => yes(i.active) },
    { head: 'Demo', width: 8, value: (i) => (i.demo ? 'Yes' : null) },
  ], d.items);

  const purchases = report.records('Purchases', 'Purchases', 'Purchases', 'Orders to suppliers, what they cost and whether they are paid', 'Orders from these days, and older ones still open or not paid.', [
    { head: 'Order', width: 11, value: (p) => orderNo(p.number) },
    { head: 'Ordered', width: 13, kind: 'day', value: (p) => dayOf(p.createdAt) },
    { head: 'Supplier', width: 24, value: (p) => p.supplier.name },
    { head: 'What', width: 44, kind: 'long', value: (p) => p.lines.map((l) => `${(l.received ?? l.quantity).toLocaleString('en-KE')} ${l.item.unit} ${l.item.name}`).join(', ') },
    { head: 'Status', width: 13, tones: { Ordered: 'wait', Received: 'good', Cancelled: 'quiet' }, value: (p) => ({ ordered: 'Ordered', received: 'Received', cancelled: 'Cancelled' })[p.status] },
    { head: 'Received', width: 13, kind: 'day', value: (p) => dayOf(p.receivedAt) },
    { head: 'Total KES', width: 13, kind: 'kes', value: (p) => p.total },
    { head: 'Bill', width: 12, tones: { 'Not paid': 'wait', Paid: 'good' }, value: (p) => (p.status !== 'received' || !p.total ? null : p.expenses.length ? 'Paid' : 'Not paid') },
    { head: 'Bill number', width: 14, value: (p) => p.billNumber },
    { head: 'Entered by', width: 18, value: (p) => by(p.enteredBy) },
    { head: 'Demo', width: 8, value: (p) => (p.demo ? 'Yes' : null) },
  ], d.purchases);

  const suppliers = report.records('Suppliers', 'Suppliers', 'Suppliers', 'Who the farm buys from', 'Phone numbers are masked.', [
    { head: 'Supplier', width: 28, value: (s) => s.name },
    { head: 'Phone (masked)', width: 16, value: (s) => maskPhone(s.phone) },
    { head: 'What they sell', width: 36, kind: 'long', value: (s) => s.supplies },
    { head: 'In use', width: 9, value: (s) => yes(s.active) },
    { head: 'Demo', width: 8, value: (s) => (s.demo ? 'Yes' : null) },
  ], d.suppliers);

  const attendance = report.records('Attendance', 'Attendance', 'Attendance', 'Who was at work, and from when to when', 'Hours are counted when both times are known.', [
    { head: 'Day', width: 13, kind: 'day', value: (a) => dateOnly(a.day) },
    { head: 'Person', width: 24, value: (a) => a.staff.name },
    { head: 'Started', width: 18, kind: 'moment', value: (a) => moment(a.inAt) },
    { head: 'Ended', width: 18, kind: 'moment', value: (a) => moment(a.outAt) },
    { head: 'Hours', width: 9, kind: 'hours', value: (a, r) => (a.outAt ? calc(`(${at(r, 4)}-${at(r, 3)})*24`, () => (moment(a.outAt)! - moment(a.inAt)!) * 24) : null) },
    { head: 'Corrected by', width: 20, value: (a) => by(a.changedBy) },
    { head: 'Why', width: 34, kind: 'long', value: (a) => a.reason },
  ], d.attendance);

  const staff = report.records('Staff', 'StaffList', 'Staff', 'Everyone with a staff login', 'Phone numbers and emails are masked. Passwords are never in this file.', [
    { head: 'Name', width: 24, value: (s) => s.name },
    { head: 'Role', width: 12, value: (s) => ROLES[s.role] },
    { head: 'Login', width: 12, tones: { On: 'good', Off: 'quiet' }, value: (s) => (s.active ? 'On' : 'Off') },
    { head: 'Phone (masked)', width: 16, value: (s) => maskPhone(s.phone) },
    { head: 'Email (masked)', width: 28, value: (s) => maskEmail(s.email) },
    { head: 'Since', width: 13, kind: 'day', value: (s) => dayOf(s.createdAt) },
    { head: 'Must change password', width: 13, value: (s) => yes(s.mustChangePassword) },
    { head: 'Demo', width: 8, value: (s) => (s.demo ? 'Yes' : null) },
  ], d.staff);

  report.records('Egg Prices', 'EggPrices', 'Egg Prices', 'Every price that was set, and from when', 'All prices so far, not only those of these days.', [
    { head: 'From', width: 18, kind: 'moment', value: (p) => moment(p.effectiveFrom) },
    { head: 'A tray KES', width: 12, kind: 'kes', value: (p) => p.perCrate },
    { head: 'One egg KES', width: 12, kind: 'kes', value: (p) => p.perLooseEgg },
    { head: 'Set by', width: 22, value: (p) => by(p.setBy) },
  ], d.prices);

  report.records('Activity Log', 'ActivityLog', 'Activity Log', 'Who changed what, and when', `The latest ${LOG_ROWS.toLocaleString('en-KE')} entries of these days, newest first.`, [
    { head: 'When', width: 18, kind: 'moment', value: (a) => moment(a.createdAt) },
    { head: 'Who', width: 24, value: (a) => a.userName },
    { head: 'What', width: 34, value: (a) => a.action },
    { head: 'Details', width: 70, kind: 'long', value: (a) => hidePhones(a.description) },
  ], d.activity);

  // ── One row per day, added up from the sheets above ──
  const days: string[] = [];
  for (let day = d.from; day <= d.to; day = addDays(day, 1)) days.push(day);
  const HEADS = { day: 1, start: 3, collected: 4, sold: 6, back: 7, broken: 8, free: 9, home: 10, corrections: 11, end: 12, cash: 14, mpesa: 15, refunds: 16, spent: 17 };
  let store = d.opening;
  const perDay = new Map<string, { eggs: Map<string, number>; held: number; broken: number; cash: number; mpesa: number; refunds: number; spent: number; sales: number }>();
  const on = (day: string) => {
    let x = perDay.get(day);
    if (!x) perDay.set(day, (x = { eggs: new Map(), held: 0, broken: 0, cash: 0, mpesa: 0, refunds: 0, spent: 0, sales: 0 }));
    return x;
  };
  const key = (n: number) => new Date((n - 25_569) * 86_400_000).toISOString().slice(0, 10);
  const nameOf = (e: ReportData['eggs'][number]) => (e.type === 'count' ? (e.first ? 'First count' : 'Store counted') : EGGS[e.type]);
  for (const e of d.eggs) if (!e.voidedAt) {
    const x = on(key(dayOf(e.happenedAt)!));
    x.eggs.set(nameOf(e), (x.eggs.get(nameOf(e)) ?? 0) + (e.change ?? 0));
    if (e.type === 'collected') { x.held += e.held ?? 0; x.broken += e.collection?.broken ?? 0; }
  }
  for (const p of d.payments) { on(key(dayOf(p.receivedAt)!))[p.method] += p.amount; if (p.refundedAt) on(key(dayOf(p.refundedAt)!)).refunds += p.amount; }
  for (const e of d.expenses) if (!e.voidedAt) on(key(dayOf(e.happenedAt)!)).spent += e.amount;
  for (const s of d.sales) if (s.paidAt && s.status !== 'voided') on(key(dayOf(s.paidAt)!)).sales += 1;

  // The day is criterion A of every sum. The results come from the totals above, because adding up a year row by row is slow.
  const eggSum = (r: number, head: string, what: string) => `SUMIFS(${eggs.range(head)},${eggs.range('Day')},$A${r},${eggs.range('What')},"${what}",${eggs.range('In the sums')},"Yes")`;
  const ofDay = (what: string, sign: 1 | -1) => (day: string, r: number) => ({ f: `${sign < 0 ? '-' : ''}${eggSum(r, 'Eggs', what)}/30`, v: (sign * (on(day).eggs.get(what) ?? 0)) / 30 + 0 });
  const CORRECTIONS = ['First count', 'Store counted', 'Moved to held', 'Put back from held'];
  const paid = (method: string) => (r: number) => `SUMIFS(${payments.range('Amount KES')},${payments.range('Day')},$A${r},${payments.range('Paid with')},"${method}")`;
  const daily = report.records('Daily Record', 'DailyRecord', 'Daily Record', 'One row per day: eggs in and out of the store, and money', 'Eggs are in trays: 52 14/30 is 52 trays and 14 eggs. Every figure is added up from the other sheets.', [
    { head: 'Day', width: 14, kind: 'day', value: (day) => dayNumber(day) },
    { head: 'Weekday', width: 10, value: (day) => weekday(dayNumber(day)) },
    { head: 'Store at start', width: 13, kind: 'trays', value: (_, r) => (r === 5 ? { f: `${d.opening}/30`, v: d.opening / 30 } : { f: at(r - 1, HEADS.end), v: store / 30 }) },
    { head: 'Collected', width: 13, kind: 'trays', value: ofDay('Collected', 1) },
    { head: 'Collected, but held', width: 12, kind: 'trays', value: (day, r) => ({ f: `${eggSum(r, 'Held eggs', 'Collected')}/30`, v: on(day).held / 30 }) },
    { head: 'Sold', width: 13, kind: 'trays', value: ofDay('Sold', -1) },
    { head: 'Came back', width: 12, kind: 'trays', value: ofDay('Came back', 1) },
    { head: 'Broken in the store', width: 12, kind: 'trays', value: ofDay('Broken in the store', -1) },
    { head: 'Given free', width: 12, kind: 'trays', value: ofDay('Given free', -1) },
    { head: 'Home use', width: 12, kind: 'trays', value: ofDay('Home use', -1) },
    { head: 'Corrections', width: 13, kind: 'trays', value: (day, r) => ({ f: `(${CORRECTIONS.map((w) => eggSum(r, 'Eggs', w)).join('+')})/30`, v: CORRECTIONS.reduce((n, w) => n + (on(day).eggs.get(w) ?? 0), 0) / 30 }) },
    { head: 'Store at end', width: 13, kind: 'trays', value: (day, r) => {
      for (const n of on(day).eggs.values()) store += n;
      return { f: `ROUND(C${r}+D${r}-F${r}+G${r}-H${r}-I${r}-J${r}+K${r},6)`, v: Math.round((store / 30) * 1e6) / 1e6 };
    } },
    { head: 'Broken when collecting', width: 14, kind: 'trays', value: (day, r) => ({ f: `${eggSum(r, 'Broken when collecting', 'Collected')}/30`, v: on(day).broken / 30 }) },
    { head: 'Cash KES', width: 12, kind: 'kes', value: (day, r) => ({ f: paid('Cash')(r), v: on(day).cash }) },
    { head: 'M-Pesa KES', width: 12, kind: 'kes', value: (day, r) => ({ f: paid('M-Pesa')(r), v: on(day).mpesa }) },
    { head: 'Given back KES', width: 12, kind: 'kes', value: (day, r) => ({ f: `SUMIFS(${payments.range('Amount KES')},${payments.range('Given back on')},$A${r})`, v: on(day).refunds }) },
    { head: 'Spent KES', width: 12, kind: 'kes', value: (day, r) => ({ f: `SUMIFS(${expenses.range('Amount KES')},${expenses.range('Day')},$A${r},${expenses.range('In the sums')},"Yes")`, v: on(day).spent }) },
    { head: 'Money in KES', width: 13, kind: 'kes', value: (day, r) => ({ f: `N${r}+O${r}-P${r}`, v: on(day).cash + on(day).mpesa - on(day).refunds }) },
    { head: 'Left over KES', width: 13, kind: 'kes', value: (day, r) => ({ f: `R${r}-Q${r}`, v: on(day).cash + on(day).mpesa - on(day).refunds - on(day).spent }) },
  ], days);

  return { eggs, sales, payments, expenses, closes, customers, birds, flock, batches, products, due, treatments, moves, items, purchases, suppliers, attendance, staff, daily } satisfies Record<string, Records>;
}
export type Books = ReturnType<typeof writeRecords>;
