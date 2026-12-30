import { Fragment, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Download, Printer, Table2 } from "lucide-react";
import { COMPANY, COMPANY_FILE } from "@shared/brand";
import { formatEggs, splitEggs } from "@shared/eggs";
import { farmDay } from "@shared/time";
import { Blank, Loaded } from "@/components/form/States";
import { TablePager } from "@/components/page/DataTable";
import { saveCsv } from "@/lib/saveCsv";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import type { EggRow, EggTableData } from "./eggs-types";
import { count } from "./flock-types";
import { dayLabel, DayRange, useDays } from "./parts";

const PAGE = 10;
type Figures = Omit<EggRow, "day" | "opening">;
const collected = (r: Figures) => r.morning + r.afternoon;
const isEmpty = (r: EggRow) => !(r.opening || r.closing || collected(r) || r.held || r.broken || r.sold || r.given || r.corrections);

/** The columns once: for the table, its totals and the spreadsheet. `wide` ones are left out on phones. */
const COLUMNS: { name: string; of: (r: Figures) => number; wide?: boolean; strong?: boolean; start?: boolean; signed?: boolean }[] = [
  { name: "Morning", of: (r) => r.morning, wide: true, start: true },
  { name: "Afternoon", of: (r) => r.afternoon, wide: true },
  { name: "Collected", of: collected, strong: true },
  { name: "Sold", of: (r) => r.sold, start: true },
  { name: "Given, eaten", of: (r) => r.given, wide: true },
  { name: "Broken", of: (r) => r.broken, wide: true },
  { name: "Corrections", of: (r) => r.corrections, wide: true, start: true, signed: true },
  { name: "In store", of: (r) => r.closing, strong: true },
];
const cell = (c: (typeof COLUMNS)[number]) => ["num", c.wide && "hide-sm", c.strong && "strong", c.start && "start"].filter(Boolean).join(" ");

/** Full trays, then the eggs left over in a column of their own, so that the trays line up. */
export function Trays({ n, signed }: { n: number; signed?: boolean }) {
  if (!n) return <span className="et-n none"><b>-</b><i /></span>;
  const { trays, loose } = splitEggs(Math.abs(n));
  const sign = n < 0 ? "− " : signed ? "+ " : "";
  if (!trays) return <span className="et-few">{sign}{formatEggs(loose)}</span>;
  return <span className="et-n"><b>{sign}{count(trays)}</b><i>{loose > 0 && `+ ${loose}`}</i></span>;
}

/** Kept by the page, so that an entry saved there shows here too. */
export function useEggTable() {
  const range = useDays("30");
  return { range, ...useLoad<EggTableData>(farmApi, `/eggs/table?from=${range.days.from}&to=${range.days.to}`) };
}

function download({ from, to }: EggTableData, rows: EggRow[]) {
  const split = (n: number) => { const { trays, loose } = splitEggs(Math.abs(n)); return n < 0 ? [-trays, -loose] : [trays, loose]; };
  saveCsv(`${COMPANY_FILE}-eggs-${from}-to-${to}`, [["Day", ...COLUMNS.flatMap((c) => [`${c.name.replace(",", " or")} (trays)`, `${c.name.replace(",", " or")} (extra eggs)`])], ...rows.map((r) => [r.day, ...COLUMNS.flatMap((c) => split(c.of(r)))])]);
}

/** The egg record, one row for each day, sorted by any column. A day opens in place, with `children` under it. Printing gives every row, not only the page that shows. */
export default function EggTable({ table, day, onOpen, children }: { table: ReturnType<typeof useEggTable>; day: string | null; onOpen: (day: string) => void; children: ReactNode }) {
  const { from, to } = table.range.days;
  const [sort, setSort] = useState({ by: "Day", up: false });
  const [at, setAt] = useState({ page: 1, of: "" });
  const page = at.of === from + to ? at.page : 1; // other days start on the first page again
  const today = farmDay();
  // Before the first entry there is nothing to show.
  const all = table.data?.days ?? [];
  const start = all.findIndex((r) => !isEmpty(r));
  const rows = start < 0 ? [] : all.slice(start).reverse();
  const column = COLUMNS.find((c) => c.name === sort.by);
  const sorted = [...rows].sort((a, b) => (column ? column.of(a) - column.of(b) || a.day.localeCompare(b.day) : a.day.localeCompare(b.day)) * (sort.up ? 1 : -1));
  const most = Math.max(1, ...rows.map(collected));
  /** The same column again turns the order round; a new one starts with the most, or the newest. */
  const head = (name: string, label: ReactNode, className?: string) => {
    const on = sort.by === name;
    return (
      <th key={name} scope="col" className={className} aria-sort={on ? (sort.up ? "ascending" : "descending") : undefined}>
        <button type="button" className="et-sort" title={`Sort by ${name.toLowerCase()}`} onClick={() => { setSort({ by: name, up: on && !sort.up }); setAt({ page: 1, of: from + to }); }}>{label}{on && (sort.up ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />)}</button>
      </th>
    );
  };
  return (
    <section className="fa-card et" aria-label="Daily record">
      <header className="et-head">
        <div><h2>Daily record</h2><p className="fa-card-sub">In trays of 30. The small number is eggs in a tray that isn&apos;t full. Tap a day to open it, or a heading to sort.</p></div>
        {rows.length > 0 && (
          <div className="et-tools">
            <button type="button" className="f-btn" onClick={() => download(table.data!, rows)}><Download size={18} aria-hidden="true" /> Spreadsheet</button>
            <button type="button" className="f-btn" onClick={() => window.print()}><Printer size={18} aria-hidden="true" /> Print</button>
          </div>
        )}
      </header>
      <p className="fa-print">{COMPANY}: daily egg record, {dayLabel(from)} to {dayLabel(to, { day: "numeric", month: "short", year: "numeric" })}</p>
      <DayRange state={table.range} />
      <Loaded state={table}>
        {() => {
          if (!rows.length) return <Blank icon={Table2} title="No egg record in these days">Each day you record gets its own row here.</Blank>;
          const sum = (pick: (r: Figures) => number) => rows.reduce((n, r) => n + pick(r), 0);
          const total: Figures = { morning: sum((r) => r.morning), afternoon: sum((r) => r.afternoon), held: sum((r) => r.held), broken: sum((r) => r.broken), sold: sum((r) => r.sold), given: sum((r) => r.given), corrections: sum((r) => r.corrections), closing: 0 };
          const laid = collected(total);
          const facts = [
            ["Collected", formatEggs(laid)], ["Average a day", formatEggs(Math.round(laid / rows.length))], ["Sold", formatEggs(total.sold)],
            ["Broken", laid + total.broken ? `${((total.broken / (laid + total.broken)) * 100).toFixed(1)}%` : "-"],
          ];
          return (
            <>
              <dl className="et-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
              <div className="dt fe-table">
                <table>
                  <thead>
                    <tr className="et-groups"><td /><th colSpan={3} scope="colgroup" className="start">Collected</th><th colSpan={3} scope="colgroup" className="start">Went out</th><th colSpan={2} scope="colgroup" className="start">Store</th><td className="et-go" /></tr>
                    <tr>{head("Day", "Day")}{COLUMNS.map((c) => head(c.name, c.name === "Collected" ? <><span className="et-total">Total</span><span className="et-short">Collected</span></> : c.name, cell(c)))}<th className="et-go"><span className="sr-only">Open</span></th></tr>
                  </thead>
                  <tbody>
                    {sorted.map((r, i) => {
                      const open = r.day === day;
                      const off = Math.floor(i / PAGE) + 1 === page ? "" : " et-off";
                      return (
                        <Fragment key={r.day}>
                          <tr className={`click${open ? " is-open" : ""}${off}`} onClick={() => onOpen(r.day)}>
                            <td><button type="button" className="et-day" aria-expanded={open} aria-label={dayLabel(r.day, { weekday: "long", day: "numeric", month: "long" })} onClick={(e) => { e.stopPropagation(); onOpen(r.day); }}><b>{dayLabel(r.day)}</b><span>{r.day === today ? "Today" : dayLabel(r.day, { weekday: "short" })}</span></button></td>
                            {COLUMNS.map((c) => (
                              <td key={c.name} className={cell(c)}>
                                {c.name === "In store" && r.closing === 0 ? <span className="et-n"><b>0</b><i /></span> : <Trays n={c.of(r)} signed={c.signed} />}
                                {c.name === "Collected" && r.held > 0 && <small>{formatEggs(r.held)} held</small>}
                                {c.name === "Collected" && <span className="et-bar" aria-hidden="true"><i style={{ width: `${(collected(r) / most) * 100}%` }} /></span>}
                              </td>
                            ))}
                            <td className="et-go"><ChevronDown size={18} aria-hidden="true" /></td>
                          </tr>
                          {open && !off && <tr className="et-open"><td colSpan={COLUMNS.length + 2}>{children}</td></tr>}
                        </Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot><tr><th scope="row">{rows.length === 1 ? "1 day" : `All ${rows.length} days`}</th>{COLUMNS.map((c) => <td key={c.name} className={cell(c)}>{c.name !== "In store" && <Trays n={c.of(total)} signed={c.signed} />}</td>)}<td className="et-go" /></tr></tfoot>
                </table>
                <TablePager page={page} pageSize={PAGE} total={rows.length} onPage={(p) => setAt({ page: p, of: from + to })} label={rows.length === 1 ? "day" : "days"} />
              </div>
              <p className="fa-note">“In store” is at the end of the day. “Corrections” are store counts, and eggs moved to or from the held eggs.</p>
            </>
          );
        }}
      </Loaded>
    </section>
  );
}
