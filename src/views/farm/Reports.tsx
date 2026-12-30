import { useState } from "react";
import { Bird, Download, Egg, FileSpreadsheet, Printer, Receipt, Scale, TrendingUp } from "lucide-react";
import { COMPANY_FILE } from "@shared/brand";
import { formatEggs } from "@shared/eggs";
import { farmDay } from "@shared/time";
import { TextField } from "@/components/form/Fields";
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
import { moneyIn, type Report } from "./reports-types";

const shillings = (n: number) => (n < 0 ? `− ${kes(-n)}` : kes(n));

/** The same figures as the table, for a spreadsheet. */
function download(r: Report) {
  const rows = [["Day", "Eggs collected", "Eggs sold", "Cash in KES", "M-Pesa in KES", "Given back KES", "Spent KES", "Left KES"], ...r.days.map((d) => [d.day, d.collected, d.sold, d.cash, d.mpesa, d.refunds, d.spent, moneyIn(d) - d.spent])];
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
      <button type="button" className="f-btn" disabled={busy} onClick={fetchFile}><FileSpreadsheet size={18} aria-hidden="true" /> {busy ? "Making the file…" : "Excel report"}</button>
      {problem && <p className="fa-note" role="alert">{problem}</p>}
    </>
  );
}

function EggSum({ eggs }: { eggs: Report["eggs"] }) {
  const lines: [string, number][] = [["Collected", eggs.collected], ["Moved to held eggs", -eggs.held], ["Held eggs put back", eggs.released], ["Sold", -eggs.sold], ["Came back", eggs.returned], ["Broken in the store", -eggs.broken], ["Given free", -eggs.gifts], ["Home use", -eggs.homeUse], ["First count", eggs.firstCount], ["Count differences", eggs.difference]];
  return (
    <dl className="fe-sum">
      <div><dt>In the store at the start</dt><dd>{formatEggs(eggs.opening)}</dd></div>
      {lines.filter(([label, n]) => n !== 0 || label === "Collected").map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{signed(n)}</dd></div>)}
      <div className="total"><dt>In the store at the end</dt><dd>{formatEggs(eggs.closing)}</dd></div>
    </dl>
  );
}

/** Eggs and money for any days: SmartPOS's daily report and system reports in one page. */
export default function Reports() {
  const { user } = useStaff();
  const owner = user?.role === "owner";
  const range = useDays(owner ? "30" : "1");
  const [day, setDay] = useState(farmDay);
  const { from, to } = owner ? range.days : { from: day, to: day };
  const loaded = useLoad<Report>(farmApi, `/reports?from=${from}&to=${to}`);
  // While other days load, the old figures must not stand under the new dates.
  const state = loaded.data && (loaded.data.from !== from || loaded.data.to !== to) ? { ...loaded, data: null } : loaded;
  return (
    <div className="fa">
      <PageHeader title="Reports" subtitle="Added up from the same records as every other page."
        actions={loaded.data && <>{owner ? <ExcelButton from={from} to={to} /> : <button type="button" className="f-btn" onClick={() => download(loaded.data!)}><Download size={18} aria-hidden="true" /> Spreadsheet</button>}<button type="button" className="f-btn" onClick={() => window.print()}><Printer size={18} aria-hidden="true" /> Print</button></>} />
      {owner ? <DayRange state={range} /> : <div className="fa-range"><TextField label="Which day?" type="date" value={day} max={farmDay()} onChange={(d) => d && d <= farmDay() && setDay(d)} /></div>}
      <Loaded state={state}>
        {(r) => {
          const many = r.days.length > 1;
          const bars = (value: (d: Report["days"][number]) => number) => r.days.map((d) => ({ key: d.day, label: dayLabel(d.day), title: dayLabel(d.day, { weekday: "long", day: "numeric", month: "long" }), value: value(d) }));
          return (
            <>
              <p className="fa-print">{many ? `${dayLabel(r.from, { day: "numeric", month: "long", year: "numeric" })} to ` : ""}{dayLabel(r.to, { day: "numeric", month: "long", year: "numeric" })}</p>
              <StatTiles cols={4}>
                <StatTile label="Money in" icon={TrendingUp} tone="green" value={shillings(r.money.income)} hint={`${r.sales.count} ${r.sales.count === 1 ? "sale" : "sales"}`} />
                <StatTile label="Spent" icon={Receipt} tone="gold" value={kes(r.money.spent)} />
                <StatTile label="Left over" icon={Scale} tone={r.money.left < 0 ? "red" : "teal"} value={shillings(r.money.left)} hint={r.money.left < 0 ? "More went out than came in" : "Money in less money spent"} />
                <StatTile label="Eggs collected" icon={Egg} tone="gold" value={formatEggs(r.eggs.collected + r.eggs.collectedHeld)} hint={`${r.eggs.brokenCollecting + r.eggs.broken} broken${r.eggs.collectedHeld ? `, ${formatEggs(r.eggs.collectedHeld)} held back` : ""}`} />
              </StatTiles>
              {many && (
                <div className="fa-lead-grid">
                  <Card title="Money in each day" sub="Cash and M-Pesa, less money given back"><BarChart label="Money in each day" bars={bars(moneyIn)} format={shillings} /></Card>
                  <Card title="Eggs collected each day" sub="Good eggs that reached the store"><BarChart label="Eggs collected each day" bars={bars((d) => d.collected)} format={formatEggs} tone="gold" /></Card>
                </div>
              )}
              <div className="fa-lead-grid">
                <Card title="Money">
                  <dl className="fe-sum">
                    <div><dt>Cash</dt><dd>{kes(r.money.cash)}</dd></div><div><dt>M-Pesa</dt><dd>{kes(r.money.mpesa)}</dd></div>
                    {r.money.refunds > 0 && <div><dt>Given back</dt><dd>− {kes(r.money.refunds)}</dd></div>}
                    <div><dt>Spent</dt><dd>− {kes(r.money.spent)}</dd></div>
                    <div className="total"><dt>Left over</dt><dd>{shillings(r.money.left)}</dd></div>
                  </dl>
                  {r.sales.discounts > 0 && <p className="fa-note">{kes(r.sales.discounts)} was given as discounts.</p>}
                </Card>
                <Card title="Eggs"><EggSum eggs={r.eggs} />{(r.eggs.collectedHeld > 0 || r.eggs.thrownAway > 0) && <p className="fa-note">Because of a medicine, {formatEggs(r.eggs.collectedHeld)} were collected but never entered the store, and {formatEggs(r.eggs.thrownAway)} were thrown away.</p>}</Card>
                <Card title="Where the money went">{r.expenses.length ? <ShareList rows={r.expenses.map((e) => ({ label: e.category, value: e.amount }))} total={r.money.spent} format={kes} /> : <p className="fa-note">Nothing was spent.</p>}</Card>
                <Card title="Who bought">{r.buyers.length ? <ShareList rows={r.buyers.map((b) => ({ label: b.name, value: b.total, hint: `${formatEggs(b.eggs)} in ${b.sales} ${b.sales === 1 ? "sale" : "sales"}` }))} total={r.buyers.reduce((n, b) => n + b.total, 0)} format={kes} /> : <p className="fa-note">Nobody bought eggs.</p>}</Card>
              </div>
              {r.birdsDied > 0 && <p className="fa-notice"><Bird size={20} aria-hidden="true" /> <span>{r.birdsDied} {r.birdsDied === 1 ? "bird" : "birds"} died {many ? "in these days" : "on this day"}.</span></p>}
              {many && (
                <div className="dt fa-days" tabIndex={0} role="group" aria-label="Every day">
                  <table>
                    <thead><tr><th>Day</th><th className="num">Trays collected</th><th className="num">Trays sold</th><th className="num">Money in, KES</th><th className="num">Spent, KES</th></tr></thead>
                    <tbody>{[...r.days].reverse().map((d) => <tr key={d.day}><td>{dayLabel(d.day, { weekday: "short", day: "numeric", month: "short" })}</td><td className="num"><Trays n={d.collected} /></td><td className="num"><Trays n={d.sold} /></td><td className="num dt-amount">{moneyIn(d).toLocaleString("en-KE")}</td><td className="num">{d.spent.toLocaleString("en-KE")}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
              <p className="fa-note">This is what the farm recorded, not a tax return. Ask your accountant what KRA needs.</p>
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
