import { colName, Workbook, type Calc, type Look, type Sheet, type Style, type Value } from '@server/lib/xlsx/xlsx';
import type { Chart } from '@server/lib/xlsx/chart';
import { farmDay } from '@shared/time';

/* The look of the report and its building blocks: title bands, sections, tables of records, and sums over those records. */

// ── Look ──
const GREEN = '1F5A3A';
const LINE = 'E3E8E5';
export const TABS = { overview: GREEN, analysis: 'F5B82E', records: '94A099' };
/** Checked for colour blindness. Always used in this order; every slice also has its name and number beside it. */
export const COLORS = ['2F8557', 'E0A11B', '2563EB', '0891B2', '7C3AED', 'B7601F'];
export const TRAYS = '[=0]"-";[<0]-#,##0 ??/30;#,##0 ??/30';
export const KES = '#,##0;-#,##0';
/** Shillings along the edge of a chart: 20k, 1.5M. */
export const KES_AXIS = '[>=1000000]0.0,,"M";[>=1000]#,##0,"k";#,##0';
export const SHARE = '0.0%';
export const DAY = 'ddd d mmm yyyy';
export const COUNT = '#,##0';

const TONES = { good: { color: '174730', fill: 'E6F0EA' }, wait: { color: '7A4F0F', fill: 'FBF1DD' }, bad: { color: 'A61B1B', fill: 'FBEAEA', bold: true }, quiet: { color: '6B7670', fill: 'F1F5F3' } } satisfies Record<string, Look>;
export type Tone = keyof typeof TONES;
export const toneLook = (tone: Tone): Look => TONES[tone];

const BAND: Style = { bold: true, size: 16, color: 'FFFFFF', fill: GREEN, indent: 1 };
const NOTE: Style = { italic: true, size: 9, color: '6B7670', indent: 1 };
const SECTION: Style = { bold: true, size: 11, color: GREEN, fill: 'E6F0EA', indent: 1, bottom: ['medium', GREEN] };
const HEADING: Style = { bold: true, color: 'FFFFFF', fill: GREEN, wrap: true, align: 'left', indent: 1 };
const HEADING_RIGHT: Style = { ...HEADING, align: 'right', indent: 0 };
const HEADING_CENTRE: Style = { ...HEADING, align: 'center', indent: 0 };
const LINK: Style = { bold: true, underline: true, color: GREEN, indent: 1, bottom: ['thin', LINE] };

const made = new Map<string, Style>();
/** One line of a table on an analysis sheet. */
export function body(o: { format?: string; bold?: boolean; total?: boolean; striped?: boolean; align?: Style['align']; wrap?: boolean } = {}): Style {
  const key = JSON.stringify(o);
  let style = made.get(key);
  if (!style) {
    style = { format: o.format, bold: o.bold || o.total, align: o.align ?? 'left', indent: o.align === 'right' || o.align === 'center' ? 0 : 1, wrap: o.wrap, fill: o.striped ? 'F8FAF9' : undefined, bottom: ['thin', LINE], ...(o.total && { top: ['thin', '15211B'] }) };
    made.set(key, style);
  }
  return style;
}

// ── Times, as Excel keeps them: days since 1900, in Nairobi ──
export const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000 + 25_569;
export const moment = (at: Date | null) => at && Math.round((at.getTime() + 3 * 3_600_000) / 1000) / 86_400 + 25_569;
export const dayOf = (at: Date | null) => at && dayNumber(farmDay(at));
/** For days kept without a time. */
export const dateOnly = (at: Date | null) => at && dayNumber(at.toISOString().slice(0, 10));
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const weekday = (day: number) => WEEKDAYS[(day + 5) % 7];
export const hourOf = (at: Date) => (at.getUTCHours() + 3) % 24;

/** Enough to recognise a number or address by, not enough to use it. */
export const maskPhone = (p: string | null) => p && `${p.slice(0, 2)}** *** ${p.slice(-3)}`;
export const maskEmail = (e: string | null) => e && e.replace(/^(.{1,2})[^@]*/, '$1*****');

// ── Formulas ──
type Part = Calc | number;
const asCalc = (p: Part): Calc => (typeof p === 'number' ? { f: String(p), v: p } : p);
const num = (v: number | string) => (typeof v === 'number' ? v : 0);
/** A sum inside another formula needs brackets; a cell or a single function doesn't. */
const wrap = (f: string) => (/^[\w$!'. ]+$/.test(f) || /^[A-Z]+\([^()]*\)$/.test(f) ? f : `(${f})`);
/** `calc('{0}-{1}', (a, b) => a - b, x, y)`: the formula, and the same sum worked out now. */
export const calc = (formula: string, work: (...n: number[]) => number, ...parts: Part[]): Calc => {
  const all = parts.map(asCalc);
  return { f: formula.replace(/\{(\d)\}/g, (_, i) => wrap(all[Number(i)].f)), v: work(...all.map((p) => num(p.v))) + 0 };
};
export const add = (...parts: Part[]) => calc(parts.map((_, i) => `{${i}}`).join('+'), (...n) => n.reduce((a, b) => a + b, 0), ...parts);
export const minus = (a: Part, b: Part) => calc('{0}-{1}', (x, y) => x - y, a, b);
export const negative = (a: Part) => calc('-{0}', (x) => -x, a);
/** Eggs as trays. */
export const trays = (eggs: Part) => calc('{0}/30', (n) => n / 30, eggs);
/** `a / b`, or a dash when there is nothing to divide by. */
export const divide = (a: Part, b: Part): Calc => {
  const [x, y] = [asCalc(a), asCalc(b)];
  return { f: `IFERROR(${wrap(x.f)}/${wrap(y.f)},"-")`, v: num(y.v) ? num(x.v) / num(y.v) : '-' };
};

// ── A sheet of records: one row each, with filters ──
export type Kind = 'text' | 'long' | 'day' | 'moment' | 'number' | 'kes' | 'trays' | 'hours';
export type Column<T> = { head: string; width: number; kind?: Kind; tones?: Record<string, Tone>; value: (row: T, r: number) => Value };
type Test = string | number | { filled: true } | { empty: true } | { op: '>' | '>=' | '<=' | '<'; than: Part } | { same: Calc };
export type Where = Record<string, Test | Test[]>;

const FORMATS: Partial<Record<Kind, string>> = { day: 'dd-mmm-yyyy', moment: 'dd-mmm-yyyy hh:mm', number: '#,##0;-#,##0', kes: KES, trays: TRAYS, hours: '0.0' };
const CELLS = Object.fromEntries((['text', 'long', 'day', 'moment', 'number', 'kes', 'trays', 'hours'] as Kind[]).map((k) => [k, { format: FORMATS[k], align: k === 'text' || k === 'long' ? 'left' : k === 'day' || k === 'moment' ? 'center' : 'right', wrap: k === 'long', indent: k === 'text' || k === 'long' ? 1 : 0 } satisfies Style])) as Record<Kind, Style>;
const headingFor = (kind: Kind = 'text') => ({ left: HEADING, right: HEADING_RIGHT, center: HEADING_CENTRE })[CELLS[kind].align as 'left'];
const FIRST = 5;

export class Records {
  constructor(readonly sheet: Sheet, private heads: string[], private values: (string | number | null)[][]) {}
  get count() { return this.values.length; }
  col(head: string) {
    const i = this.heads.indexOf(head);
    if (i < 0) throw new Error(`${this.sheet.name} has no column "${head}"`);
    return i;
  }
  /** A column of every record. When there are none it is the empty row below the "No records yet" line. */
  range(head: string) { return this.sheet.range(this.col(head) + 1, this.values.length ? FIRST : FIRST + 1, this.values.length ? FIRST + this.values.length - 1 : FIRST + 1); }
  cells(head: string, format?: string) { return { sheet: this.sheet, col: this.col(head) + 1, from: FIRST, to: Math.max(FIRST, FIRST + this.values.length - 1), format }; }
  numbers(head: string) { const c = this.col(head); return this.values.map((v) => num(v[c] ?? 0)); }

  private tests(where: Where) {
    return Object.entries(where).flatMap(([head, tests]) => (Array.isArray(tests) ? tests : [tests]).map((test) => {
      const c = this.col(head);
      const [criterion, passes] = this.test(test);
      return { formula: `${this.range(head)},${criterion}`, passes: (row: (string | number | null)[]) => passes(row[c]) };
    }));
  }
  private test(test: Test): [string, (v: string | number | null) => boolean] {
    const same = (v: string | number | null, w: string | number) => (typeof v === 'string' && typeof w === 'string' ? v.toLowerCase() === w.toLowerCase() : v === w);
    if (typeof test === 'string') return [`"${test}"`, (v) => same(v, test)];
    if (typeof test === 'number') return [String(test), (v) => same(v, test)];
    if ('filled' in test) return ['"<>"', (v) => v !== null && v !== ''];
    if ('empty' in test) return ['""', (v) => v === null || v === ''];
    if ('same' in test) return [test.same.f, (v) => same(v, test.same.v)];
    const than = asCalc(test.than);
    const compare = { '>': (a: number, b: number) => a > b, '>=': (a: number, b: number) => a >= b, '<': (a: number, b: number) => a < b, '<=': (a: number, b: number) => a <= b }[test.op];
    return [`"${test.op}"&${than.f}`, (v) => typeof v === 'number' && compare(v, num(than.v))];
  }
  tally(where: Where): Calc {
    const tests = this.tests(where);
    return { f: `COUNTIFS(${tests.map((t) => t.formula).join(',')})`, v: this.values.filter((row) => tests.every((t) => t.passes(row))).length };
  }
  sum(head: string, where: Where = {}): Calc {
    const tests = this.tests(where);
    const c = this.col(head);
    let v = 0;
    for (const row of this.values) if (tests.every((t) => t.passes(row))) v += num(row[c] ?? 0);
    return { f: tests.length ? `SUMIFS(${this.range(head)},${tests.map((t) => t.formula).join(',')})` : `SUM(${this.range(head)})`, v };
  }
  /** Where the largest figure of one column stands: what another column says there, and the figure itself. */
  best(figure: string, label: string): [answer: Calc, most: Calc] { return bestOf(this.range(figure), this.numbers(figure), this.range(label), this.values.map((v) => v[this.col(label)] ?? '')); }
}

/** The label beside the largest figure, and that figure. A dash when all are zero. `day`: the labels are days. */
export function bestOf(figures: string, values: number[], labels: string, names: (string | number)[], day = typeof names[0] === 'number'): [Calc, Calc] {
  const top = Math.max(0, ...values);
  const found = names[values.indexOf(top)];
  const pick = `INDEX(${labels},MATCH(MAX(${figures}),${figures},0))`;
  const name = typeof found === 'number' && day ? new Date((found - 25_569) * 86_400_000).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '') : found;
  return [{ f: `IF(MAX(${figures})<=0,"-",${day ? `TEXT(${pick},"ddd d mmm")` : pick})`, v: top > 0 ? name : '-' }, { f: `MAX(0,${figures})`, v: top }];
}

// ── The book ──
export type Listing = { group: keyof typeof TABS; sheet: string; holds: string; rows: number | null };

export class Report {
  readonly book: Workbook;
  readonly listing: Listing[] = [];
  constructor(readonly farm: string, private stamp: string) { this.book = new Workbook(farm, `${farm} report`, 'F4F7F5'); }

  /** A sheet with its title band. `holds` goes on the contents page, `note` under the title. */
  page(group: keyof typeof TABS, name: string, title: string, holds: string, note: string, widths: number[], rows: number | null = null) {
    const s = this.book.add(name, TABS[group]);
    s.widths = widths;
    this.listing.push({ group, sheet: name, holds, rows });
    widths.forEach((_, i) => s.set(1, i + 1, i ? null : `${this.farm} - ${title}`, BAND));
    s.merge(1, 1, widths.length);
    s.height(1, 32);
    s.set(2, 1, `${this.stamp} - ${note}`, NOTE);
    s.height(2, 18);
    return s;
  }

  records<T>(name: string, table: string, title: string, holds: string, note: string, columns: Column<T>[], rows: T[]): Records {
    // Room for the filter button beside each heading.
    const widths = columns.map((c) => c.width + (c.width < 20 ? 3 : 1));
    const s = this.page('records', name, title, holds, `${rows.length.toLocaleString('en-KE')} ${rows.length === 1 ? 'record' : 'records'}. ${note}`, widths, rows.length);
    columns.forEach((c, i) => s.set(FIRST - 1, i + 1, c.head, headingFor(c.kind)));
    s.height(FIRST - 1, 30);
    const last = FIRST + rows.length - 1;
    const values = rows.map((row, i) => {
      let lines = 1;
      const written = columns.map((c, k) => {
        const value = c.value(row, FIRST + i);
        s.set(FIRST + i, k + 1, value, CELLS[c.kind ?? 'text']);
        if (c.kind === 'long' && typeof value === 'string') lines = Math.max(lines, Math.min(20, Math.ceil(value.length / (widths[k] * 0.95))));
        return value !== null && typeof value === 'object' ? value.v : value;
      });
      if (lines > 1) s.height(FIRST + i, lines * 13 + 4);
      return written;
    });
    if (rows.length) {
      s.table = { name: table, ref: `A${FIRST - 1}:${colName(columns.length)}${last}`, heads: columns.map((c) => c.head) };
      columns.forEach((c, i) => Object.entries(c.tones ?? {}).forEach(([equal, tone]) => s.rules.push({ ref: `${colName(i + 1)}${FIRST}:${colName(i + 1)}${last}`, equal, look: TONES[tone] })));
    } else s.set(FIRST, 1, 'No records yet.', NOTE);
    s.freeze = { row: FIRST - 1, col: 1 };
    // Wide lists print over two or three pages side by side, with the first column on each, instead of too small to read.
    s.pagesWide = Math.max(1, Math.round(widths.reduce((n, w) => n + w, 0) / 190));
    return new Records(s, columns.map((c) => c.head), values);
  }
}

// ── Analysis sheets: sections under each other, each with its chart on the right ──
/** Label, five figures, a gap, and room for the charts. */
export const WIDE = [34, 14, 14, 14, 14, 14, 3, 13, 13, 13, 13, 13, 13];
const CHART_LEFT = 8;
const CHART_RIGHT = 14;
const CHART_ROWS = 14;

export type Head = string | { text: string; format: string };
const headText = (h: Head) => (typeof h === 'string' ? h : h.text);

export class Layout {
  r = 4;
  private pageStart = 1;
  private pageRows: number;
  constructor(readonly s: Sheet) {
    // Printed at the size that fits the paper's width, so a section can start a new page instead of being cut in two.
    const width = s.widths.reduce((n, w) => n + w * 7 + 5, 0) * 0.75;
    s.scale = Math.min(100, Math.floor((690 / width) * 100));
    this.pageRows = Math.floor(508 / (s.scale / 100) / 16.5);
  }

  /** Moves to a new printed page when the next rows wouldn't fit on this one. */
  private keep(rows: number) {
    if (this.r - this.pageStart + rows <= this.pageRows || this.r === 4) return;
    this.s.breaks.push(this.r - 1);
    this.pageStart = this.r;
  }

  heading(title: string, columns: number) {
    for (let c = 1; c <= columns; c++) this.s.set(this.r, c, c === 1 ? title : null, SECTION);
    this.s.height(this.r, 20);
    this.r += 1;
  }

  /** Lines of a label and a figure. Says where each figure stands. */
  figures(title: string, lines: [label: string, value: Value, format?: string, bold?: boolean][], chart?: (from: number) => Omit<Chart, 'place'>) {
    this.keep(Math.max(lines.length + 1, chart ? CHART_ROWS : 0));
    const top = this.r;
    this.heading(title, 2);
    const from = this.r;
    lines.forEach(([label, value, format = COUNT, bold], i) => {
      this.s.set(this.r, 1, label, body({ striped: i % 2 === 1, total: bold }));
      this.s.set(this.r, 2, value, body({ striped: i % 2 === 1, format, align: 'right', total: bold }));
      this.r += 1;
    });
    const end = this.r;
    if (chart) this.s.charts.push({ ...chart(from), place: [4, top, 10, top + CHART_ROWS] });
    this.r = Math.max(end, chart ? top + CHART_ROWS : 0) + 1;
    return from;
  }

  /**
   * A table with a heading row, and a total when asked for. `share`: adds each row's part of the total of that column (0 = the first figure).
   * `chart` gets the first and last row of the lines.
   */
  table({ title, heads, rows, total, share, chart, none, tones, scale }: {
    title: string; heads: Head[]; rows: ((r: number) => Value[])[]; total?: boolean[]; share?: number;
    chart?: (from: number, to: number) => Omit<Chart, 'place'>; none?: string; tones?: Record<number, Record<string, Tone>>; scale?: Record<number, string>;
  }) {
    const { s } = this;
    const all: Head[] = share === undefined ? heads : [...heads, { text: 'Share', format: SHARE }];
    this.keep(Math.max(Math.min(rows.length, 25) + 3, chart ? CHART_ROWS : 0));
    const top = this.r;
    this.heading(title, all.length);
    all.forEach((h, c) => s.set(this.r, c + 1, headText(h), c ? HEADING_RIGHT : HEADING));
    if (all.some((h, c) => headText(h).length > s.widths[c])) s.height(this.r, 30);
    this.r += 1;
    const from = this.r;
    const to = from + rows.length - 1;
    const formatOf = (c: number) => { const h = all[c]; return typeof h === 'string' ? (c ? COUNT : undefined) : h.format; };
    if (!rows.length) { s.set(this.r, 1, none ?? 'Nothing recorded in these days.', NOTE); this.r += 1; }
    rows.forEach((line, i) => {
      line(this.r).forEach((value, c) => s.set(this.r, c + 1, value, body({ striped: i % 2 === 1, format: formatOf(c), align: c ? 'right' : 'left' })));
      this.r += 1;
    });
    const sums = heads.map((_, c): Calc | null => (total?.[c] && rows.length ? { f: `SUM(${colName(c + 1)}${from}:${colName(c + 1)}${to})`, v: rows.reduce((n, _row, i) => n + num(s.shown(from + i, c + 1)), 0) } : null));
    if (total && rows.length) {
      sums.forEach((sum, c) => s.set(this.r, c + 1, c ? sum : 'Total', body({ total: true, format: formatOf(c), align: c ? 'right' : 'left' })));
      this.r += 1;
    }
    if (share !== undefined && rows.length) {
      const c = share + 2;
      const whole = sums[share + 1]!;
      const totalCell: Calc = { f: `${colName(c)}$${to + 1}`, v: whole.v };
      for (let r = from; r <= to + 1; r++) s.set(r, all.length, divide(s.here(r, c), totalCell), body({ striped: r <= to && (r - from) % 2 === 1, format: SHARE, align: 'right', total: r > to }));
    }
    if (rows.length) {
      for (const [c, map] of Object.entries(tones ?? {})) for (const [equal, tone] of Object.entries(map)) s.rules.push({ ref: `${colName(Number(c))}${from}:${colName(Number(c))}${to}`, equal, look: TONES[tone] });
      for (const [c, color] of Object.entries(scale ?? {})) s.rules.push({ ref: `${colName(Number(c))}${from}:${colName(Number(c))}${to}`, scale: ['FFFFFF', color] });
    }
    const end = this.r;
    // An empty chart says nothing.
    if (chart && rows.length > 1) {
      const drawn = chart(from, to);
      if (drawn.series.some(({ values: v }) => Array.from({ length: v.to - v.from + 1 }, (_, i) => v.sheet.shown(v.from + i, v.col)).some((n) => n !== 0 && n !== '-'))) {
        s.charts.push({ ...drawn, place: [CHART_LEFT, top, CHART_RIGHT, Math.max(top + CHART_ROWS, drawn.kind === 'bars' ? Math.min(end, top + 24) : 0)] });
        this.r = Math.max(end, top + CHART_ROWS);
      }
    }
    this.r += 1;
    return { from, to, total: to + 1 };
  }

  /** A chart across the whole sheet. */
  wide(chart: Omit<Chart, 'place'>) {
    this.keep(CHART_ROWS + 1);
    this.s.charts.push({ ...chart, place: [1, this.r, this.s.widths.length + 1, this.r + CHART_ROWS] });
    this.r += CHART_ROWS + 1;
  }
  note(text: string) {
    this.s.set(this.r, 1, text, NOTE);
    this.r += 2;
  }
  /** Parts of a whole: a donut while the colours can be told apart, bars after that. */
  parts(title: string, name: string, from: number, to: number, col = 2, format = COUNT): Omit<Chart, 'place'> {
    const cells = (c: number) => ({ sheet: this.s, col: c, from, to });
    return { kind: to - from < COLORS.length ? 'donut' : 'bars', title, labels: cells(1), series: [{ name, values: cells(col), color: COLORS[0] }], colors: COLORS, format: format === KES ? KES_AXIS : format };
  }
}

export const STYLES = { NOTE, SECTION, HEADING, HEADING_RIGHT, HEADING_CENTRE, LINK };
