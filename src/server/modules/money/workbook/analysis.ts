import { colName, type Calc, type Value } from '@server/lib/xlsx/xlsx';
import { addDays } from '@shared/time';
import type { ReportData } from './load';
import {
  add, bestOf, body, calc, COLORS, COUNT, DAY, dayNumber, divide, KES, KES_AXIS, Layout, minus, negative, SHARE, STYLES, toneLook, TRAYS, trays, WEEKDAYS, WIDE,
  type Records, type Report,
} from './parts';
import { BUYERS, CHANNELS, DUE, LAYING, METHODS, PAID_FROM, SALE_STATUS, type Books } from './records';

/* The sheets that add up and compare. Every figure is a formula over the record sheets. */
const YES = { 'In the sums': 'Yes' };
const HEAT = 'A9CDB8';
/** The different names in use, the way they were first written. Excel doesn't tell capitals from small letters either. */
const distinct = (names: (string | null | undefined)[]) => [...new Map(names.flatMap((n): [string, string][] => (n ? [[n.toLowerCase(), n]] : [])).reverse()).values()].reverse();
/** Most first, as it is now; a corrected figure doesn't move its row. */
const bySize = <T>(list: T[], size: (x: T) => number) => [...list].sort((a, b) => size(b) - size(a));
type Labelled = { label: string; r: number };
const same = ({ label, r }: Labelled): { same: Calc } => ({ same: { f: `$A${r}`, v: label } });

export function writeAnalysis(report: Report, b: Books, d: ReportData) {
  const { eggs, sales, payments, expenses, daily } = b;
  const days = { labels: daily.cells('Day', 'd mmm') };
  const collectedEggs = (where = {}) => add(eggs.sum('Eggs', { What: 'Collected', ...YES, ...where }), eggs.sum('Held eggs', { What: 'Collected', ...YES, ...where }));
  const sheet = (name: string, holds: string, note: string, widths = WIDE) => report.page('analysis', name, name, holds, note, widths);

  // ── Summary: made first, because the first and last day are used by the others ──
  const summary = report.page('overview', 'Summary', 'Summary', 'Headline figures: eggs, money, birds, stores, health and people', 'Eggs are in trays: 52 14/30 is 52 trays and 14 eggs.', [38, 20, 3, 13, 13, 13, 13, 13, 13]);
  const top = new Layout(summary);
  const period = top.figures('These days', [['First day', dayNumber(d.from), DAY], ['Last day', dayNumber(d.to), DAY], ['Days', calc('{1}-{0}+1', (a, z) => z - a + 1, { f: 'B5', v: dayNumber(d.from) }, { f: 'B6', v: dayNumber(d.to) })]]);
  const first = summary.far(period, 2);
  const last = summary.far(period + 1, 2);
  const between = [{ op: '>=' as const, than: first }, { op: '<=' as const, than: last }];

  const sold = negative(eggs.sum('Eggs', { What: 'Sold', ...YES }));
  const out = (what: string) => trays(negative(eggs.sum('Eggs', { What: what, ...YES })));
  const donut = (title: string, name: string, col: number, format: string) => (rows: number) => (from: number) => ({ kind: 'donut' as const, title, labels: { sheet: summary, col: 1, from, to: from + rows - 1 }, series: [{ name, values: { sheet: summary, col, from, to: from + rows - 1 }, color: COLORS[0] }], colors: COLORS, format });
  const out1 = top.figures('Where the eggs went (trays)', [
    ['Sold and handed over', trays(sold), TRAYS], ['Given free', out('Given free'), TRAYS], ['Home use', out('Home use'), TRAYS], ['Broken in the store', out('Broken in the store'), TRAYS],
    ['Broken when collecting', trays(eggs.sum('Broken when collecting', { What: 'Collected', ...YES })), TRAYS],
  ], donut('Where the eggs went', 'Trays', 2, TRAYS)(5));
  const S = (r: number) => summary.here(r, 2);
  const firstRow = daily.sheet.far(5, 3);
  const corrections = trays(add(...['First count', 'Store counted', 'Moved to held', 'Put back from held'].map((w) => eggs.sum('Eggs', { What: w, ...YES }))));
  const store = top.r + 1;
  top.figures('Eggs in the store (trays)', [
    ['In the store at the start', firstRow, TRAYS],
    ['Collected into the store', trays(eggs.sum('Eggs', { What: 'Collected', ...YES })), TRAYS],
    ['Came back from customers', trays(eggs.sum('Eggs', { What: 'Came back', ...YES })), TRAYS],
    ['Sold, given, used or broken', { f: `-SUM(B${out1}:B${out1 + 3})`, v: -[0, 1, 2, 3].reduce((n, i) => n + Number(summary.shown(out1 + i, 2)), 0) + 0 }, TRAYS],
    ['Counts and held eggs', corrections, TRAYS],
  ]);
  top.r -= 1;
  const storeEnd = top.r;
  summary.set(storeEnd, 1, 'In the store at the end', body({ total: true }));
  summary.set(storeEnd, 2, { f: `ROUND(SUM(B${store}:B${store + 4}),6)`, v: Math.round([0, 1, 2, 3, 4].reduce((n, i) => n + Number(summary.shown(store + i, 2)), 0) * 1e6) / 1e6 }, body({ total: true, format: TRAYS, align: 'right' }));
  summary.set(storeEnd + 1, 1, 'Held now, not for sale', body());
  summary.set(storeEnd + 1, 2, d.held / 30, body({ format: TRAYS, align: 'right' }));
  summary.set(storeEnd + 2, 1, 'Collected in all, held eggs too', body({ striped: true }));
  summary.set(storeEnd + 2, 2, trays(collectedEggs()), body({ striped: true, format: TRAYS, align: 'right' }));
  summary.set(storeEnd + 3, 1, 'Collected on an average day', body());
  summary.set(storeEnd + 3, 2, divide(S(storeEnd + 2), summary.here(period + 2, 2)), body({ format: TRAYS, align: 'right' }));
  top.r = storeEnd + 5;

  const inDays = { Day: between };
  const cash = top.figures('Money (KES)', [
    ['Cash', payments.sum('Amount KES', { 'Paid with': 'Cash', ...inDays }), KES], ['M-Pesa', payments.sum('Amount KES', { 'Paid with': 'M-Pesa', ...inDays }), KES],
    ['Given back', negative(payments.sum('Amount KES', { 'Given back on': between })), KES],
  ], donut('How people paid', 'KES', 2, KES)(2));
  let r = cash + 3;
  const line = (label: string, value: Value, format: string, total = false) => { summary.set(r, 1, label, body({ total })); summary.set(r, 2, value, body({ total, format, align: 'right' })); r += 1; };
  line('Money in', { f: `SUM(B${cash}:B${cash + 2})`, v: [0, 1, 2].reduce((n, i) => n + Number(summary.shown(cash + i, 2)), 0) }, KES, true);
  line('Spent', negative(expenses.sum('Amount KES', YES)), KES);
  line('Left over', add(S(cash + 3), S(cash + 4)), KES, true);

  const soldTrays = trays(sales.sum('Eggs', YES));
  const saleRows = top.figures('Sales', [
    ['Sales', sales.tally(YES)], ['Trays paid for', soldTrays, TRAYS], ['Sold for, KES', sales.sum('Total KES', YES), KES], ['Discounts, KES', sales.sum('Discount KES', YES), KES],
  ], undefined);
  top.r -= 1;
  r = top.r;
  line('An average sale, KES', divide(S(saleRows + 2), S(saleRows)), KES);
  line('A tray went for, KES', divide(S(saleRows + 2), S(saleRows + 1)), KES);
  top.r = r + 1;

  const birds = top.figures('Birds now', [...Object.values(LAYING), 'Not known'].map((l) => [l, b.birds.sum('Birds', { Laying: l })] as [string, Value]), donut('Birds by laying', 'Birds', 2, COUNT)(4));
  r = birds + 4;
  line('All birds', { f: `SUM(B${birds}:B${birds + 3})`, v: [0, 1, 2, 3].reduce((n, i) => n + Number(summary.shown(birds + i, 2)), 0) }, COUNT, true);
  line('Died in these days', b.flock.sum('Birds', { What: 'Died', ...YES }), COUNT);
  line('Culled in these days', b.flock.sum('Birds', { What: 'Culled', ...YES }), COUNT);

  const owed = b.purchases.sum('Total KES', { Bill: 'Not paid' });
  const stores = top.figures('Stores and buying', [
    ['Things in the stores', b.items.tally({ 'In use': 'Yes' })], ['Running low', b.items.tally({ Status: 'Low' })], ['Orders on the way', b.purchases.tally({ Status: 'Ordered' })],
    ['Bills not paid', b.purchases.tally({ Bill: 'Not paid' })], ['Owed to suppliers, KES', owed, KES],
  ]);
  top.figures('Health', [
    ['Vaccines and medicines on the list', b.products.tally({ 'In use': 'Yes' })], ['Checked by a vet', b.products.tally({ 'In use': 'Yes', 'Checked by a vet': 'Yes' })],
    ['Given in these days', b.treatments.tally(YES)], ['Doses overdue', b.due.tally({ 'Stands at': 'Overdue' })],
  ]);
  top.figures('People', [
    ['Staff logins on', b.staff.tally({ Login: 'On' })], ['Days worked, everyone together', b.attendance.tally({ Person: { filled: true } })], ['Customers on the list', b.customers.tally({ Name: { filled: true } })],
  ]);

  // ── Egg production ──
  const make = sheet('Egg Production', 'Trays by day, weekday, round and group, against a target you can change', 'Eggs collected, held ones too, in trays.');
  const l1 = new Layout(make);
  const perDay = summary.far(storeEnd + 3, 2);
  const each = daily.numbers('Collected').map((n, i) => n + daily.numbers('Collected, but held')[i]);
  const active = each.filter((n) => n > 0);
  l1.heading('Against your target', 6);
  const target = l1.r;
  const goal = Math.round(active.reduce((n, x) => n + x, 0) / (active.length || 1));
  make.set(target, 1, 'Trays wanted a day (edit me)', body({ bold: true }));
  make.set(target, 2, goal, { bold: true, color: '1D4ED8', fill: 'FFF2CC', format: '#,##0', align: 'right', box: ['thin', '94A099'] });
  make.amounts.push({ ref: `B${target}`, title: 'Your target', text: 'Type how many trays you want each day. The figures below follow.' });
  make.set(target, 3, 'Starts at your average on days with eggs. Type your own.', STYLES.NOTE);
  const collectedByDay = `(${daily.range('Collected')}+${daily.range('Collected, but held')})`;
  // A hair of tolerance: thirds of a tray can't be written exactly.
  const reached: Calc = { f: `SUMPRODUCT(--(${collectedByDay}>0),--(${collectedByDay}>=B${target}-0.0001))`, v: active.filter((n) => n >= goal - 0.0001).length };
  const recorded: Calc = { f: `SUMPRODUCT(--(${collectedByDay}>0))`, v: active.length };
  const put = (label: string, value: Value, format = COUNT, striped = false) => { l1.r += 1; make.set(l1.r, 1, label, body({ striped })); make.set(l1.r, 2, value, body({ striped, format, align: 'right' })); };
  put('Days with eggs recorded', recorded);
  put('Days that reached it', reached, COUNT, true);
  put('Share of days that reached it', divide(make.here(target + 2, 2), make.here(target + 1, 2)), SHARE);
  put('Average on days with eggs', divide(trays(collectedEggs()), make.here(target + 1, 2)), TRAYS, true);
  const layingBirds = summary.far(birds, 2);
  put('Eggs a day from 100 laying birds', divide(calc('{0}*3000', (n) => n * 3000, make.here(target + 4, 2)), layingBirds), '0.0');
  const layRate = make.far(target + 5, 2);
  l1.r += 1;
  l1.note('The last line uses the birds laying now, so it is a guide: earlier days may have had more or fewer.');
  if (d.from !== d.to) l1.wide({ kind: 'columns', title: 'Trays collected into the store each day', ...days, series: [{ name: 'Trays', values: daily.cells('Collected', TRAYS), color: COLORS[1] }] });
  const roundTable = (title: string, head: string, column: string, labels: string[], chartTitle: string) => l1.table({
    title, heads: [head, 'Collections', { text: 'Trays', format: TRAYS }], total: [false, true, true], share: 1,
    rows: labels.map((label) => (row) => [label, eggs.tally({ What: 'Collected', ...YES, [column]: same({ label, r: row }) }), trays(collectedEggs({ [column]: same({ label, r: row }) }))]),
    chart: (from, to) => l1.parts(chartTitle, 'Trays', from, to, 3, '#,##0'),
  });
  roundTable('By round', 'Round', 'Round', ['Morning', 'Afternoon'], 'Trays by round');
  const weekdays = l1.table({
    title: 'By weekday', heads: ['Weekday', 'Days with eggs', { text: 'Trays', format: TRAYS }, { text: 'Average a day', format: TRAYS }], total: [false, true, true, false], scale: { 4: HEAT },
    rows: WEEKDAYS.map((label) => (row) => {
      const mine = { Weekday: same({ label, r: row }) };
      const n: Calc = { f: `SUMPRODUCT(--(${daily.range('Weekday')}=$A${row}),--(${collectedByDay}>0))`, v: each.filter((x, i) => x > 0 && WEEKDAYS[(dayNumber(addDays(d.from, i)) + 5) % 7] === label).length };
      const t = add(daily.sum('Collected', mine), daily.sum('Collected, but held', mine));
      return [label, n, t, divide({ f: `C${row}`, v: t.v }, { f: `B${row}`, v: n.v })];
    }),
  });
  const groups = distinct(d.eggs.map((e) => e.collection?.group?.name));
  if (groups.length) {
    roundTable('By group', 'Group', 'Group', groups, 'Trays by group');
    l1.note('Only collections written down for a group are here. The rest was collected for the whole farm together.');
  }

  // ── Money ──
  const money = sheet('Money', 'Money in and out by day and month, expenses by category, cash box differences', 'In Kenyan shillings, as recorded. This is not a tax return.');
  const l2 = new Layout(money);
  if (d.from !== d.to) l2.wide({ kind: 'columns', title: 'Money in and spent each day (KES)', ...days, series: [{ name: 'Money in', values: daily.cells('Money in KES', KES), color: COLORS[0] }, { name: 'Spent', values: daily.cells('Spent KES', KES), color: COLORS[1] }], format: KES_AXIS });
  const months = distinct(Array.from({ length: Math.round((Date.parse(d.to) - Date.parse(d.from)) / 86_400_000) + 1 }, (_, i) => addDays(d.from, i).slice(0, 7)));
  l2.table({
    title: 'By month', heads: [{ text: 'Month', format: 'mmmm yyyy' }, { text: 'Trays collected', format: TRAYS }, { text: 'Trays sold', format: TRAYS }, { text: 'Money in', format: KES }, { text: 'Spent', format: KES }, { text: 'Left over', format: KES }], total: [false, true, true, true, true, true],
    rows: months.map((m) => (row) => {
      const from = { f: `$A${row}`, v: dayNumber(`${m}-01`) };
      const next = addDays(`${m}-28`, 4).slice(0, 7);
      const month = { Day: [{ op: '>=' as const, than: from }, { op: '<' as const, than: { f: `EDATE($A${row},1)`, v: dayNumber(`${next}-01`) } }] };
      const [income, spent] = [daily.sum('Money in KES', month), daily.sum('Spent KES', month)];
      return [dayNumber(`${m}-01`), add(daily.sum('Collected', month), daily.sum('Collected, but held', month)), daily.sum('Sold', month), income, spent, minus({ f: `D${row}`, v: income.v }, { f: `E${row}`, v: spent.v })];
    }),
  });
  const share = (layout: Layout, title: string, head: string, records: Records, column: string, amount: string, labels: string[], unit: string, chartTitle: string, where: Parameters<Records['tally']>[0] = YES) => layout.table({
    title, heads: [head, unit, { text: 'KES', format: KES }], total: [false, true, true], share: 1,
    rows: labels.map((label) => (row) => [label, records.tally({ ...where, [column]: same({ label, r: row }) }), records.sum(amount, { ...where, [column]: same({ label, r: row }) })]),
    chart: (from, to) => layout.parts(chartTitle, 'KES', from, to, 3, KES), none: 'Nothing in these days.',
  });
  share(l2, 'How people paid', 'Paid with', payments, 'Paid with', 'Amount KES', Object.values(METHODS), 'Payments', 'How people paid', inDays);
  const live = d.expenses.filter((e) => !e.voidedAt);
  const spentOn = (name: string) => live.reduce((n, e) => n + (e.category.trim().toLowerCase() === name.toLowerCase() ? e.amount : 0), 0);
  const categories = share(l2, 'Where the money went', 'Category', expenses, 'Category', 'Amount KES', bySize(distinct(live.map((e) => e.category.trim())), spentOn), 'Times', 'Where the money went');
  share(l2, 'Paid from', 'From', expenses, 'Paid from', 'Amount KES', Object.values(PAID_FROM), 'Times', 'Expenses paid from');
  const { closes } = b;
  l2.figures('Cash box', [
    ['Times it was closed', closes.tally({ Closed: { op: '>', than: 0 } })], ['Times there was too little', closes.tally({ Difference: { op: '<', than: 0 } })],
    ['Times there was too much', closes.tally({ Difference: { op: '>', than: 0 } })], ['Differences added up, KES', closes.sum('Difference'), KES], ['Taken out, KES', closes.sum('Taken out'), KES],
  ]);

  // ── Sales & customers ──
  const buyers = sheet('Sales & Customers', 'Who bought, how they ordered, and where each sale stands', 'Only paid sales are added up, except under "Where each sale stands".');
  const l3 = new Layout(buyers);
  const bought = (id: string) => d.sales.reduce((n, s) => n + (s.customerId === id && s.paidAt && s.paidAt >= d.during.gte && s.paidAt < d.during.lt && s.status !== 'voided' ? s.total : 0), 0);
  const top15 = bySize(d.customers.map((c, i) => ({ c, row: 5 + i, total: bought(c.id) })), (x) => x.total).filter((x) => x.total > 0).slice(0, 15);
  const cust = b.customers;
  const best = l3.table({
    title: 'Best customers', heads: ['Customer', 'Sales', { text: 'Trays', format: TRAYS }, { text: 'KES', format: KES }], total: [false, true, true, true],
    rows: top15.map(({ row }) => () => ['Name', 'Sales', 'Trays', 'Bought KES'].map((h) => cust.sheet.far(row, cust.col(h) + 1))),
    chart: (from, to) => ({ kind: 'bars', title: 'Best customers (KES)', labels: { sheet: buyers, col: 1, from, to }, series: [{ name: 'KES', values: { sheet: buyers, col: 4, from, to }, color: COLORS[0] }], format: KES_AXIS }),
    none: 'Nobody on the customer list bought eggs in these days.',
  });
  share(l3, 'By kind of customer', 'Kind', sales, 'Kind of customer', 'Total KES', [...Object.values(BUYERS), 'Not on the list'], 'Sales', 'Sales by kind of customer');
  share(l3, 'Where it was sold', 'Sold', sales, 'Sold', 'Total KES', Object.values(CHANNELS), 'Sales', 'At the farm and online');
  l3.table({
    title: 'Where each sale stands', heads: ['Status', 'Sales', { text: 'KES', format: KES }], total: [false, true, true],
    rows: Object.values(SALE_STATUS).map((label) => (row) => [label, sales.tally({ Status: same({ label, r: row }) }), sales.sum('Total KES', { Status: same({ label, r: row }) })]),
  });

  // ── Time patterns ──
  const time = sheet('Time Patterns', 'Weekday by hour: when people buy and when eggs are collected', 'Nairobi time. The darker the box, the busier.', [16, ...Array.from({ length: 24 }, () => 5), 8]);
  const l4 = new Layout(time);
  const heat = (title: string, records: Records, where: Parameters<Records['tally']>[0]) => {
    l4.heading(title, 26);
    ['Day and hour', ...Array.from({ length: 24 }, (_, h) => h), 'Total'].forEach((h, i) => time.set(l4.r, i + 1, h, i ? { ...STYLES.HEADING_CENTRE, format: '00' } : STYLES.HEADING));
    const head = l4.r;
    WEEKDAYS.forEach((label, i) => {
      const row = head + 1 + i;
      time.set(row, 1, label, body());
      for (let h = 0; h < 24; h++) time.set(row, h + 2, records.tally({ ...where, Weekday: same({ label, r: row }), Hour: { same: { f: `${colName(h + 2)}$${head}`, v: h } } }), body({ format: '0;-0;', align: 'center' }));
    });
    for (let i = 0; i < 8; i++) {
      const row = head + 1 + i;
      if (i === 7) {
        time.set(row, 1, 'Total', body({ total: true }));
        for (let c = 2; c <= 25; c++) time.set(row, c, { f: `SUM(${colName(c)}${head + 1}:${colName(c)}${head + 7})`, v: WEEKDAYS.reduce((n, _, k) => n + Number(time.shown(head + 1 + k, c)), 0) }, body({ total: true, format: '0;-0;', align: 'center' }));
      }
      time.set(row, 26, { f: `SUM(B${row}:Y${row})`, v: Array.from({ length: 24 }, (_, h) => Number(time.shown(row, h + 2))).reduce((a, n) => a + n, 0) }, body({ bold: true, total: i === 7, align: 'center' }));
    }
    time.rules.push({ ref: `B${head + 1}:Y${head + 7}`, scale: ['FFFFFF', '5FA37E'] });
    l4.r = head + 10;
    return head;
  };
  const buying = heat('Sales by weekday and hour', sales, YES);
  heat('Egg collections by weekday and hour', eggs, { What: 'Collected', ...YES });
  l4.note('Read along a row for the busy hours of that day, and down a column to compare the days.');

  // ── Flock ──
  const flockSheet = sheet('Flock', 'Birds by group, house and laying, and birds that died', 'Birds are as they are now. Deaths and culls are those of these days.');
  const l5 = new Layout(flockSheet);
  l5.table({
    title: 'By group', heads: ['Group', 'Birds', 'Laying', 'Died', 'Culled', { text: 'Died, share', format: SHARE }], total: [false, true, true, true, true, false],
    rows: d.groups.filter((g) => g.active || d.birds.some((x) => x.group.id === g.id)).map((g) => (row) => {
      const mine = { Group: same({ label: g.name, r: row }) };
      const [now, died] = [b.birds.sum('Birds', mine), b.flock.sum('Birds', { ...mine, What: 'Died', ...YES })];
      return [g.name, now, b.birds.sum('Birds', { ...mine, Laying: 'Laying' }), died, b.flock.sum('Birds', { ...mine, What: 'Culled', ...YES }), divide({ f: `D${row}`, v: died.v }, add({ f: `B${row}`, v: now.v }, { f: `D${row}`, v: died.v }))];
    }),
    chart: (from, to) => l5.parts('Birds by group', 'Birds', from, to),
  });
  const birdTable = (title: string, head: string, column: string, labels: string[], chartTitle: string) => l5.table({ title, heads: [head, 'Birds'], total: [false, true], share: 0, rows: labels.map((label) => (row) => [label, b.birds.sum('Birds', { [column]: same({ label, r: row }) })]), chart: (from, to) => l5.parts(chartTitle, 'Birds', from, to), none: 'No birds recorded yet.' });
  birdTable('By laying', 'Laying', 'Laying', [...Object.values(LAYING), 'Not known'], 'Birds by laying');
  birdTable('By house', 'House', 'House', distinct(d.birds.map((x) => x.place.house)), 'Birds by house');

  // ── Stores & buying ──
  const storeSheet = sheet('Stores & Buying', 'What is low, what was used, and what is owed to suppliers', 'Stock is as it is now.');
  const l6 = new Layout(storeSheet);
  l6.table({
    title: 'What is in the stores', heads: ['Item', 'Unit', 'In stock', 'Received', 'Used', 'Status'], none: 'Nothing on the stores list yet.', tones: { 6: { Low: 'bad', Enough: 'good', 'Not in use': 'quiet' } },
    rows: d.items.map((_, i) => () => ['Item', 'Unit', 'In stock now', 'Received', 'Used', 'Status'].map((h) => b.items.sheet.far(5 + i, b.items.col(h) + 1))),
  });
  const bills = d.purchases;
  l6.table({
    title: 'By supplier', heads: ['Supplier', 'Orders', { text: 'Received, KES', format: KES }, { text: 'Not paid, KES', format: KES }], total: [false, true, true, true], none: 'No orders in these days.',
    rows: distinct(bills.map((p) => p.supplier.name)).map((label) => (row) => {
      const mine = { Supplier: same({ label, r: row }) };
      return [label, b.purchases.tally(mine), b.purchases.sum('Total KES', { ...mine, Status: 'Received' }), b.purchases.sum('Total KES', { ...mine, Bill: 'Not paid' })];
    }),
    chart: (from, to) => l6.parts('Bought from', 'KES', from, to, 3, KES),
  });

  // ── Health ──
  const health = sheet('Health', 'Doses due, what was given, and birds treated', 'From the farm\'s own list. For advice, ask your vet.');
  const l7 = new Layout(health);
  l7.table({ title: 'Doses in the schedule', heads: ['Stands at', 'Doses'], total: [false, true], rows: Object.values(DUE).map((label) => (row) => [label, b.due.tally({ 'Stands at': same({ label, r: row }) })]) });
  l7.table({
    title: 'Given in these days', heads: ['Vaccine or medicine', 'Times', 'Birds'], total: [false, true, true], none: 'Nothing was given in these days.',
    rows: distinct(d.treatments.map((t) => t.product.name)).map((label) => (row) => { const mine = { 'Vaccine or medicine': same({ label, r: row }), ...YES }; return [label, b.treatments.tally(mine), b.treatments.sum('Birds', mine)]; }),
  });

  // ── Team ──
  const team = sheet('Team', 'Days and hours worked, collections and records per person', 'Collections count for the person who collected, records for the one who typed them in.');
  const l8 = new Layout(team);
  l8.table({
    title: 'By person', heads: ['Person', 'Days worked', { text: 'Hours', format: '#,##0.0' }, 'Collections', { text: 'Trays collected', format: TRAYS }, 'Sales entered'], total: [false, true, true, true, true, true],
    rows: distinct(d.staff.map((s) => s.name)).map((label) => (row) => {
      const me = same({ label, r: row });
      return [label, b.attendance.tally({ Person: me }), b.attendance.sum('Hours', { Person: me }), eggs.tally({ 'Collected by': me, ...YES }), trays(collectedEggs({ 'Collected by': me })), sales.tally({ 'Entered by': me, ...YES })];
    }),
    chart: (from, to) => ({ kind: 'bars', title: 'Days worked', labels: { sheet: team, col: 1, from, to }, series: [{ name: 'Days', values: { sheet: team, col: 2, from, to }, color: COLORS[0] }] }),
  });

  // ── Data quality ──
  const quality = sheet('Data Quality', 'How complete the records are, and a list of things to fix', 'A complete record is one you can trust later.', [46, 12, 12, 14, 42, 24]);
  const l9 = new Layout(quality);
  const whole = (label: string, all: Calc, filled: Calc) => (row: number): Value[] => [label, all, filled, divide({ f: `C${row}`, v: filled.v }, { f: `B${row}`, v: all.v })];
  const rounds = { What: 'Collected', ...YES };
  const filled = { filled: true as const };
  l9.table({
    title: 'How complete the records are', heads: ['What', 'Records', 'Filled in', { text: 'Complete', format: SHARE }],
    rows: [
      whole('Collections with who collected', eggs.tally(rounds), eggs.tally({ ...rounds, 'Collected by': filled })),
      whole('Collections with the group', eggs.tally(rounds), eggs.tally({ ...rounds, Group: filled })),
      whole('Sales to someone on the customer list', sales.tally(YES), minus(sales.tally(YES), sales.tally({ ...YES, 'Customer no.': 'Walk-in' }))),
      whole('Customers with a phone number', cust.tally({ Name: filled }), cust.tally({ 'Phone (masked)': filled })),
      whole('M-Pesa payments with the code', payments.tally({ 'Paid with': 'M-Pesa', ...inDays }), payments.tally({ 'Paid with': 'M-Pesa', 'M-Pesa code': filled, ...inDays })),
      whole('M-Pesa payments checked on the Till', payments.tally({ 'Paid with': 'M-Pesa', ...inDays }), payments.tally({ 'Paid with': 'M-Pesa', Checked: 'Checked', ...inDays })),
      whole('Expenses with the supplier', expenses.tally(YES), expenses.tally({ ...YES, Supplier: filled })),
      whole('Batches with a hatch date', b.batches.tally({ 'In use': 'Yes' }), b.batches.tally({ 'In use': 'Yes', 'Hatched on': filled })),
      whole('Stock items with a warning level', b.items.tally({ 'In use': 'Yes' }), b.items.tally({ 'In use': 'Yes', 'Warn at': filled })),
      whole('Treatments with the lot number', b.treatments.tally(YES), b.treatments.tally({ ...YES, 'Lot number': filled })),
      whole('Workdays with a finishing time', b.attendance.tally({ Person: filled }), b.attendance.tally({ Person: filled, Ended: filled })),
    ],
  });
  l9.heading('Things to fix', 6);
  ['Check', 'Count', 'Why it matters', null, null, 'See sheet'].forEach((h, i) => quality.set(l9.r, i + 1, h, i === 1 ? STYLES.HEADING_RIGHT : STYLES.HEADING));
  quality.merge(l9.r, 3, 5);
  const demoRows = add(...[eggs, sales, expenses, cust, b.birds, b.items, b.suppliers, b.staff].map((x) => x.tally({ Demo: 'Yes' })));
  const checks: [string, Calc, string, Records][] = [
    ['M-Pesa codes to check', sales.tally({ Status: 'Code to check' }), 'Eggs are kept for these customers until you answer.', sales],
    ['M-Pesa payments not checked on the Till', payments.tally({ Checked: 'Waiting' }), 'The money may never have arrived.', payments],
    ['Paid orders still to pack or collect', add(sales.tally({ Status: 'Paid, to pack' }), sales.tally({ Status: 'Ready to collect' })), 'Paid eggs are still in the store and must not be sold again.', sales],
    ['Gifts waiting for approval', eggs.tally({ Approval: 'Waiting' }), 'The eggs have left, but nobody agreed to it yet.', eggs],
    ['Days with no eggs recorded', calc('{0}-{1}', (a, x) => a - x, summary.far(period + 2, 2), make.far(target + 1, 2)), 'A day without a record looks like a day without eggs.', daily],
    ['Cash box differences', add(closes.tally({ Difference: { op: '<', than: 0 } }), closes.tally({ Difference: { op: '>', than: 0 } })), 'Money was missing, or a sale or expense was not written down.', closes],
    ['Bills not paid', b.purchases.tally({ Bill: 'Not paid' }), 'Suppliers are waiting for their money.', b.purchases],
    ['Things running low', b.items.tally({ Status: 'Low' }), 'Birds without feed soon lay less.', b.items],
    ['Doses overdue', b.due.tally({ 'Stands at': 'Overdue' }), 'Birds may not be protected. Ask your vet if it is late.', b.due],
    ['Vaccines and medicines no vet has checked', b.products.tally({ 'In use': 'Yes', 'Checked by a vet': 'No, a draft' }), 'Drafts give no reminders.', b.products],
    ['Treatments with no withdrawal period', b.treatments.tally({ ...YES, 'Withdrawal days': { empty: true } }), 'Eggs stay held until it is filled in.', b.treatments],
    ['Batches with no sure hatch date', add(b.batches.tally({ 'In use': 'Yes', 'Hatch date is': 'Not known' }), b.batches.tally({ 'In use': 'Yes', 'Hatch date is': 'A guess' })), 'Vaccines are due by age, so the day may be wrong.', b.batches],
    ['Places where the head count is not confirmed', b.birds.tally({ 'Head count': 'Not confirmed' }), 'The number of birds is still a guess there.', b.birds],
    ['Records marked as demo', demoRows, 'Practice data that is counted along with the real records.', eggs],
  ];
  // Red is for what is already going wrong; the rest is waiting for someone.
  const URGENT = ['Cash box differences', 'Things running low', 'Doses overdue', 'Treatments with no withdrawal period'];
  const fixFrom = l9.r + 1;
  checks.forEach(([label, count, why, records], i) => {
    const row = fixFrom + i;
    const striped = i % 2 === 1;
    quality.set(row, 1, label, body({ striped }));
    quality.set(row, 2, count, body({ striped, format: COUNT, align: 'right' }));
    [why, null, null].forEach((v, k) => quality.set(row, 3 + k, v, body({ striped })));
    quality.merge(row, 3, 5);
    quality.rules.push({ ref: `B${row}`, above: 0, look: { ...toneLook(URGENT.includes(label) ? 'bad' : 'wait'), bold: true } });
    if (label === 'Records marked as demo') quality.set(row, 6, 'Column "Demo"', body({ striped }));
    else { quality.set(row, 6, records.sheet.name, { ...STYLES.LINK, fill: striped ? 'F8FAF9' : undefined }); quality.link(row, 6, records.sheet.name); }
  });
  const fixTo = fixFrom + checks.length - 1;
  const toFix: Calc = { f: `COUNTIF(${quality.range(2, fixFrom, fixTo)},">0")`, v: checks.filter(([, c]) => Number(c.v) > 0).length };

  // ── Insights ──
  const insights = report.page('overview', 'Insights', 'Insights', 'The findings that matter most, each with the sheet behind it', 'Every answer is a live formula. A dash means nothing was recorded yet.', [5, 44, 32, 16, 24]);
  ['#', 'Insight', 'Answer', 'Figure', 'See sheet'].forEach((h, i) => insights.set(4, i + 1, h, i === 0 || i === 3 ? STYLES.HEADING_RIGHT : STYLES.HEADING));
  insights.height(4, 22);
  const ofRows = (s: typeof money, from: number, to: number, label: number, figure: number) => {
    const list = (c: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => s.shown(from + i, c));
    return to < from ? ['-', 0] as const : bestOf(s.range(figure, from, to), list(figure).map((v) => (typeof v === 'number' ? v : 0)), s.range(label, from, to), list(label).map(String));
  };
  const sum = (row: number) => summary.far(row, 2);
  const hourRow = buying + 8;
  const hours = Array.from({ length: 24 }, (_, h) => Number(time.shown(hourRow, h + 2)));
  const busiest = Math.max(...hours);
  const hourRange = `'Time Patterns'!$B$${hourRow}:$Y$${hourRow}`;
  const hour: Calc = { f: `IF(MAX(${hourRange})=0,"-",TEXT(MATCH(MAX(${hourRange}),${hourRange},0)-1,"00")&":00 to "&TEXT(MATCH(MAX(${hourRange}),${hourRange},0)-1,"00")&":59")`, v: busiest ? `${String(hours.indexOf(busiest)).padStart(2, '0')}:00 to ${String(hours.indexOf(busiest)).padStart(2, '0')}:59` : '-' };
  const [soldNo, giftNo, homeNo, brokenNo, pickedNo] = [0, 1, 2, 3, 4].map((i) => sum(out1 + i));
  const found: [string, Value, Value, string, string][] = [
    ['Collected on an average day', 'Trays', perDay, TRAYS, 'Egg Production'],
    ['Best day for eggs', ...daily.best('Collected', 'Day'), TRAYS, 'Daily Record'],
    ['Best weekday for eggs', ...ofRows(make, weekdays.from, weekdays.to, 1, 4), TRAYS, 'Egg Production'],
    ['Eggs a day from 100 laying birds', 'With the birds laying now', layRate, '0.0', 'Egg Production'],
    ['Eggs broken', 'Share of all eggs laid', divide(add(brokenNo, pickedNo), add(sum(storeEnd + 2), pickedNo)), SHARE, 'Summary'],
    ['Eggs given free or used at home', 'Trays', add(giftNo, homeNo), TRAYS, 'Summary'],
    ['Handed over to customers', 'Trays', soldNo, TRAYS, 'Daily Record'],
    ['A tray went for', 'KES, after discounts', summary.far(saleRows + 5, 2), KES, 'Sales'],
    ['Money in', 'KES', sum(cash + 3), KES, 'Money'],
    ['Left over after expenses', 'KES', sum(cash + 5), KES, 'Money'],
    ['Best day for money', ...daily.best('Money in KES', 'Day'), KES, 'Daily Record'],
    ['Most was spent on', ...ofRows(money, categories.from, categories.to, 1, 3), KES, 'Money'],
    ['Best customer', ...ofRows(buyers, best.from, best.to, 1, 4), KES, 'Sales & Customers'],
    ['Paid by M-Pesa', 'Share of money received', divide(sum(cash + 1), add(sum(cash), sum(cash + 1))), SHARE, 'Money'],
    ['Busiest weekday for sales', ...ofRows(time, buying + 1, buying + 7, 1, 26), COUNT, 'Time Patterns'],
    ['Busiest hour for sales', hour, { f: `MAX(${hourRange})`, v: busiest }, COUNT, 'Time Patterns'],
    ['Birds that died', 'Birds', sum(birds + 5), COUNT, 'Flock'],
    ['Owed to suppliers', 'KES', sum(stores + 4), KES, 'Stores & Buying'],
    ['Things to fix', 'Kinds of problems found', toFix, COUNT, 'Data Quality'],
  ];
  found.forEach(([what, answer, figure, format, see], i) => {
    const row = 5 + i;
    const striped = i % 2 === 1;
    insights.set(row, 1, i + 1, body({ striped, align: 'right' }));
    insights.set(row, 2, what, body({ striped, bold: true }));
    insights.set(row, 3, answer, body({ striped, align: 'left' }));
    insights.set(row, 4, figure, body({ striped, format, align: 'right' }));
    insights.set(row, 5, see, { ...STYLES.LINK, fill: striped ? 'F8FAF9' : undefined });
    insights.link(row, 5, see);
    insights.height(row, 20);
  });
  insights.freeze = { row: 4, col: 0 };
}
