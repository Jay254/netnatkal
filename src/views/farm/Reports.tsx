import { useState } from "react";
import { Bird, Download, Egg, FileSpreadsheet, Printer, Receipt, Scale, TrendingUp } from "lucide-react";
import { COMPANY_FILE } from "@shared/brand";
import { formatEggs } from "@shared/eggs";
import { farmDay } from "@shared/time";
import { DateField } from "@/components/form/Fields";
import { Loaded } from "@/components/form/States";
import BarChart from "@/components/page/BarChart";
import { Card, PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { saveCsv, saveFile } from "@/lib/saveCsv";
import { useLoad } from "@/lib/useLoad";
import { errorMessage, farmApi } from "@/services/api";
import { signed } from "./egg-entries";
import { Trays } from "./EggTable";
import { ShareList } from "./Expenses";
import { kes } from "./flock-types";
import { dayLabel, DayRange, useDays } from "./parts";
import { moneyIn, type Report, type ReportDay } from "./reports-types";

const shillings = (n: number) => (n < 0 ? `− ${kes(-n)}` : kes(n));

/** Shillings without "KES", a dash for nothing; bold only for money that came in. */
const Money = ({ n, strong }: { n: number; strong?: boolean }) => (n ? <span className={strong ? "dt-amount" : ""}>{n < 0 ? `− ${(-n).toLocaleString("en-KE")}` : n.toLocaleString("en-KE")}</span> : <span className="rp-dash">-</span>);

/** The same figures as the table, for a spreadsheet. */
function download(r: Report) {
  const rows = [["Day", "Eggs collected", "Eggs sold", "Cash KES", "M-Pesa KES", "Refunds KES", "Spent KES", "Left over KES"], ...r.days.map((d) => [d.day, d.collected, d.sold, d.cash, d.mpesa, d.refunds, d.spent, moneyIn(d) - d.spent])];
  saveCsv(`${COMPANY_FILE}-${r.from}-to-${r.to}`, rows);
}

/** The owner's workbook: every sheet, made by the server. */
function ExcelButton({ from, to }: { from: string; to: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const fetchFile = async () => {
    setBusy(true);
    setProblem("");
    try {
      const { data } = await farmApi.get<Blob>(`/reports/workbook?from=${from}&to=${to}`, { responseType: "blob", timeout: 120_000 });
      saveFile(`${COMPANY_FILE}_Farm_Report_${from}_to_${to}.xlsx`, data);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="f-btn" disabled={busy} onClick={fetchFile}><FileSpreadsheet size={18} aria-hidden="true" /> {busy ? "Preparing…" : "Excel report"}</button>
      {problem && <p className="fa-note" role="alert">{problem}</p>}
    </>
  );
}

function EggSum({ eggs }: { eggs: Report["eggs"] }) {
  const lines: [string, number][] = [["Collected", eggs.collected], ["Held (withdrawal)", -eggs.held], ["Released from hold", eggs.released], ["Sold", -eggs.sold], ["Returned", eggs.returned], ["Broken (store)", -eggs.broken], ["Given away", -eggs.gifts], ["Home use", -eggs.homeUse], ["Opening count", eggs.firstCount], ["Count adjustment", eggs.difference]];
  return (
    <dl className="fe-sum">
      <div><dt>Opening stock</dt><dd>{formatEggs(eggs.opening)}</dd></div>
      {lines.filter(([label, n]) => n !== 0 || label === "Collected").map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{signed(n)}</dd></div>)}
      <div className="total"><dt>Closing stock</dt><dd>{formatEggs(eggs.closing)}</dd></div>
    </dl>
  );
}

/** Per-tray figures and the laying rate. The rate uses the laying birds on the last day for every day, so it is always an estimate. */
function KeyFigures({ r }: { r: Report }) {
  const traysSold = r.sales.eggs / 30;
  const laid = r.eggs.collected + r.eggs.collectedHeld + r.eggs.brokenCollecting;
  const traysLaid = (r.eggs.collected + r.eggs.collectedHeld) / 30;
  const feed = r.expenses.find((e) => e.category === "Feed")?.amount ?? 0;
  // Only days with a collection: a day nobody recorded is missing, not a day the hens stopped laying.
  const recorded = r.days.filter((d) => d.collected > 0).length;
  const rate = r.laying.birds && laid && recorded ? (laid / (r.laying.birds * recorded)) * 100 : null;
  return (
    <>
      <dl className="fe-sum">
        <div><dt>Average price per tray</dt><dd>{traysSold ? kes(Math.round(r.sales.total / traysSold)) : "-"}</dd></div>
        <div><dt>Feed cost per tray</dt><dd>{feed && traysLaid ? kes(Math.round(feed / traysLaid)) : "-"}</dd></div>
        <div><dt>Laying rate (estimate)</dt><dd>{rate === null ? "-" : rate < 1 ? "under 1%" : `${Math.round(rate)}%`}</dd></div>
      </dl>
      {rate !== null && <p className="fa-note">Eggs laid ÷ {r.laying.birds.toLocaleString("en-KE")} laying birds{r.laying.provisional ? " (estimated count)" : ""} × {recorded} {recorded === 1 ? "day" : "days"} with collections</p>}
      {!feed && <p className="fa-note">Feed cost: needs expenses typed Feed</p>}
    </>
  );
}

/** Eggs and money for any days: SmartPOS's daily report and system reports in one page. */
export default function Reports() {
  const { user } = useStaff();
  const owner = user?.role === "owner";
  const range = useDays(owner ? "30" : "1");
  const [day, setDay] = useState(farmDay);
  const [allDays, setAllDays] = useState(false);
  const { from, to } = owner ? range.days : { from: day, to: day };
  const loaded = useLoad<Report>(farmApi, `/reports?from=${from}&to=${to}`);
  // While other days load, the old figures must not stand under the new dates.
  const state = loaded.data && (loaded.data.from !== from || loaded.data.to !== to) ? { ...loaded, data: null } : loaded;
  return (
    <div className="fa">
      <PageHeader title="Reports" subtitle="Eggs and money · Any period"
        actions={loaded.data && <>{owner ? <ExcelButton from={from} to={to} /> : <button type="button" className="f-btn" onClick={() => download(loaded.data!)}><Download size={18} aria-hidden="true" /> Spreadsheet</button>}<button type="button" className="f-btn" onClick={() => window.print()}><Printer size={18} aria-hidden="true" /> Print</button></>} />
      {owner ? <DayRange state={range} /> : <div className="fa-range"><DateField label="Which day?" value={day} max={farmDay()} onChange={(d) => d && d <= farmDay() && setDay(d)} /></div>}
      <Loaded state={state}>
        {(r) => {
          const many = r.days.length > 1;
          const bars = (value: (d: Report["days"][number]) => number) => r.days.map((d) => ({ key: d.day, label: dayLabel(d.day), title: dayLabel(d.day, { weekday: "short", day: "numeric", month: "short" }), value: value(d) }));
          const active = r.days.filter((d) => d.collected || d.sold || d.cash || d.mpesa || d.refunds || d.spent);
          const rows = [...(allDays ? r.days : active)].reverse();
          const sum = (f: (d: ReportDay) => number) => r.days.reduce((n, d) => n + f(d), 0);
          return (
            <>
              <p className="rp-period">Period: {many ? `${dayLabel(r.from, { day: "numeric", month: "short", year: "numeric" })} – ` : ""}{dayLabel(r.to, { day: "numeric", month: "short", year: "numeric" })}</p>
              <StatTiles cols={4}>
                <StatTile label="Money in" icon={TrendingUp} tone="green" value={shillings(r.money.income)} hint={`Sales: ${r.sales.count}`} />
                <StatTile label="Spent" icon={Receipt} tone="gold" value={kes(r.money.spent)} />
                <StatTile label="Left over" icon={Scale} tone={r.money.left < 0 ? "red" : "teal"} value={shillings(r.money.left)} hint={r.money.left < 0 ? "Spent more than came in" : "Money in − spent"} />
                <StatTile label="Eggs collected" icon={Egg} tone="gold" value={formatEggs(r.eggs.collected + r.eggs.collectedHeld)} hint={r.eggs.collected + r.eggs.collectedHeld + r.eggs.brokenCollecting === 0 ? "Status: not recorded" : `Broken: ${r.eggs.brokenCollecting + r.eggs.broken}${r.eggs.collectedHeld ? ` · Held: ${formatEggs(r.eggs.collectedHeld)}` : ""}`} />
              </StatTiles>
              {many && (
                <div className="fa-lead-grid">
                  <Card title="Money in per day" sub="Cash + M-Pesa − refunds"><BarChart label="Money in per day" bars={bars(moneyIn)} format={shillings} /></Card>
                  <Card title="Eggs collected per day" sub="Good eggs into store"><BarChart label="Eggs collected per day" bars={bars((d) => d.collected)} format={formatEggs} tone="gold" /></Card>
                </div>
              )}
              <div className="fa-lead-grid">
                <Card title="Money">
                  <dl className="fe-sum">
                    <div><dt>Cash</dt><dd>{kes(r.money.cash)}</dd></div><div><dt>M-Pesa</dt><dd>{kes(r.money.mpesa)}</dd></div>
                    {r.money.refunds > 0 && <div><dt>Refunds</dt><dd>− {kes(r.money.refunds)}</dd></div>}
                    <div className="rp-sub"><dt>Money in</dt><dd>{shillings(r.money.income)}</dd></div>
                    <div><dt>Spent</dt><dd>{r.money.spent ? `− ${kes(r.money.spent)}` : kes(0)}</dd></div>
                    <div className="total"><dt>Left over</dt><dd>{shillings(r.money.left)}</dd></div>
                  </dl>
                  {r.sales.discounts > 0 && <p className="fa-note">Discounts given: {kes(r.sales.discounts)}</p>}
                  <p className="fa-note">Cash basis · Unpaid supplier bills not included</p>
                </Card>
                <Card title="Eggs"><EggSum eggs={r.eggs} />{(r.eggs.collectedHeld > 0 || r.eggs.thrownAway > 0) && <p className="fa-note">{[r.eggs.collectedHeld > 0 && `Not stocked (withdrawal): ${formatEggs(r.eggs.collectedHeld)}`, r.eggs.thrownAway > 0 && `Thrown away: ${formatEggs(r.eggs.thrownAway)}`].filter(Boolean).join(" · ")}</p>}</Card>
                <Card title="Key figures"><KeyFigures r={r} /></Card>
                {r.expenses.length > 0 && <Card title="Spent by type"><ShareList rows={r.expenses.map((e) => ({ label: e.category, value: e.amount }))} total={r.money.spent} format={kes} /></Card>}
                {r.buyers.length > 0 && <Card title="Buyers"><ShareList rows={r.buyers.map((b) => ({ label: b.name, value: b.total, hint: `${formatEggs(b.eggs)} · Sales: ${b.sales}` }))} total={r.buyers.reduce((n, b) => n + b.total, 0)} format={kes} /></Card>}
              </div>
              {r.birdsDied > 0 && <p className="fa-notice"><Bird size={20} aria-hidden="true" /> <span>Deaths: {r.birdsDied}</span></p>}
              {many && (
                <div className="dt fa-days" tabIndex={0} role="group" aria-label="Each day">
                  <div className="rp-days-head"><h2>Each day</h2><button type="button" className="f-link" onClick={() => setAllDays(!allDays)}>{allDays ? "Only days with records" : `Show all days (${r.days.length})`}</button></div>
                  {rows.length === 0 ? <p className="fa-note rp-none">No records for these days</p> : (
                    <table>
                      <thead><tr><th>Day</th><th className="num">Collected</th><th className="num">Sold</th><th className="num">Money in</th><th className="num hide-sm">Spent</th><th className="num">Left over</th></tr></thead>
                      <tbody>{rows.map((d) => <tr key={d.day}><td><span className="rp-wd">{dayLabel(d.day, { weekday: "short" })}, </span>{dayLabel(d.day)}</td><td className="num"><Trays n={d.collected} /></td><td className="num"><Trays n={d.sold} /></td><td className="num"><Money n={moneyIn(d)} strong /></td><td className="num hide-sm"><Money n={d.spent} /></td><td className="num"><Money n={moneyIn(d) - d.spent} /></td></tr>)}</tbody>
                      <tfoot><tr><th>Total</th><td className="num"><Trays n={sum((d) => d.collected)} /></td><td className="num"><Trays n={sum((d) => d.sold)} /></td><td className="num"><Money n={sum(moneyIn)} strong /></td><td className="num hide-sm"><Money n={sum((d) => d.spent)} /></td><td className="num"><Money n={sum((d) => moneyIn(d) - d.spent)} /></td></tr></tfoot>
                    </table>
                  )}
                </div>
              )}
              <p className="fa-note">Farm records only · Not a tax return</p>
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
