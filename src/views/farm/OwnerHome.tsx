import { Bird, Egg, Plus, ShoppingBasket, Wallet } from "lucide-react";
import { invoiceNo } from "@shared/sales";
import { addDays, farmDay } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { PersonCell } from "@/components/page/DataTable";
import { Card } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { birdsOf, COLORS, collectedOf, eggChart, Head, layingOf, Stat, StoreStat, traysOf, Trend, useEggDays, useFresh, useRecording } from "./dashboard-parts";
import { timeOf } from "./egg-entries";
import type { EggsNow } from "./eggs-types";
import { count, kes, type Flock } from "./flock-types";
import GiftsWaiting from "./GiftsWaiting";
import { healthTasks } from "./health-tasks";
import type { HealthNow } from "./health-types";
import { moneyTasks } from "./MoneyToday";
import { dayLabel } from "./parts";
import { moneyIn, type Report, type ReportDay, type Waiting } from "./reports-types";

type Movement = { id: string; kind: "in" | "refund" | "spent"; at: string; amount: number; saleId: string | null; who: string; number: number | null; method: string; code: string | null };
type Overview = { revenue: { total: number; cash: number; mpesa: number; sales: number; since: string | null; thisMonth: number }; latest: Movement[] };

const METHOD: Record<string, string> = { cash: "Cash", mpesa: "M-Pesa", bank: "Bank" };
const signed = (n: number) => (n < 0 ? `− ${kes(-n)}` : kes(n));

function LatestMoney({ latest }: { latest: Movement[] }) {
  const how = (m: Movement) => (m.kind === "spent" ? "Expense" : m.kind === "refund" ? "Given back" : METHOD[m.method]);
  return (
    <Card title="Latest transactions" link={{ to: "/farm/sales", label: "View all" }}>
      {latest.length === 0 ? <p className="fa-note">No transactions yet</p> : (
        <div className="db-tbl">
          <table>
            <thead><tr><th>When</th><th>Who</th><th className="wide">Method</th><th className="wide">Reference</th><th className="n">Amount</th></tr></thead>
            <tbody>
              {latest.slice(0, 5).map((m) => (
                <tr key={m.id}>
                  <td className="t">{dayLabel(farmDay(new Date(m.at)))} <span className="t">{timeOf(m.at)}</span></td>
                  <td><PersonCell name={m.who} extra={<span className="small">{how(m)}</span>} /></td>
                  <td className="wide"><span className={`pill ${m.kind === "in" ? "pill-green" : "pill-gold"}`}>{how(m)}</span></td>
                  <td className="wide mono">{m.saleId ? <Link to={`/farm/sales/${m.saleId}`}>{m.number === null ? "View" : invoiceNo(m.number)}</Link> : m.kind === "spent" ? METHOD[m.method] : "-"}</td>
                  <td className={`n${m.amount < 0 ? " out" : ""}`}>{signed(m.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** The owner's view: what needs them (only when something does), today's figures, then how the farm is going. */
export default function OwnerHome() {
  const today = farmDay();
  const flock = useLoad<Flock>(farmApi, "/flock");
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const overview = useLoad<Overview>(farmApi, "/reports/overview");
  const report = useLoad<Report>(farmApi, `/reports?from=${addDays(today, -29)}&to=${today}`);
  const eggDays = useEggDays();
  const waiting = useLoad<Waiting>(farmApi, "/reports/waiting");
  const health = useLoad<HealthNow>(farmApi, "/health");
  const fresh = useFresh(flock, eggs, overview, report, eggDays, waiting, health);
  const onEggs = () => { void eggs.reload(); void eggDays.reload(); };
  const record = useRecording({ eggs: eggs.data, flock: flock.data, onEggs, onFlock: () => { void flock.reload(); void report.reload(); } });
  const f = flock.data, e = eggs.data;

  // Only what can't wait: doses due, payments and orders, bills, low supplies. Empty on a normal day.
  const urgent = [...healthTasks(health.data, "owner"), ...moneyTasks(waiting.data)].filter(Boolean);
  const collected = e?.collections.reduce((n, c) => n + (c.collection?.good ?? 0), 0) ?? 0;
  const month = today.slice(0, 7);
  const thisMonth = report.data?.days.filter((d) => d.day.startsWith(month));
  const sumMonth = (value: (d: ReportDay) => number) => thisMonth?.reduce((n, d) => n + value(d), 0) ?? 0;

  return (
    <div className="fa db own">
      <Head about="Here's how the farm is doing." fresh={fresh}>
        <Link to="/farm/sell" className="btn btn-primary"><ShoppingBasket size={16} aria-hidden="true" /> Sell eggs</Link>
        <button type="button" className="btn btn-primary" disabled={!record.ready} onClick={() => record.open("collect")}><Plus size={16} aria-hidden="true" /> Record collection</button>
      </Head>

      {e && <GiftsWaiting gifts={e.giftsWaiting} onDone={onEggs} />}
      {urgent.length > 0 && <section className="fa-card tasks db-urgent" aria-label="Needs you now">{urgent}</section>}

      <div className="db-stats">
        <Stat
          label="Collected today" icon={Egg} tone="gold" to="/farm/eggs" link="View eggs" {...(e ? traysOf(collected) : { value: "-" })}
          meta={!e ? eggs.error || "\u00a0" : e.collections.length ? `Entries: ${e.collections.length}` : "Status: not recorded"}
        />
        <StoreStat eggs={eggs} />
        <Stat
          label="Money this month" icon={Wallet} tone="green" prefix={thisMonth ? "KES" : undefined} value={thisMonth ? count(sumMonth(moneyIn)) : "-"} to="/farm/reports" link="View reports"
          meta={!thisMonth ? report.error || "\u00a0" : <>
            <span>Spent: {kes(sumMonth((d) => d.spent))}</span>
            <span>Left over: {signed(sumMonth((d) => moneyIn(d) - d.spent))}</span>
          </>}
        />
        <Stat label="Birds" icon={Bird} tone="navy" value={f ? count(birdsOf(f)) : "-"} meta={f ? <><span>Laying: {count(layingOf(f))}</span><span>Not laying: {count(birdsOf(f) - layingOf(f))}</span></> : flock.error || "\u00a0"} to="/farm/flock" link="View flock" />
      </div>

      <div className="db-charts">
        <Trend
          title="Money in and spent" state={report} format={signed}
          lines={[{ name: "Money in", color: COLORS.green, value: moneyIn }, { name: "Spent", color: COLORS.gold, value: (d) => d.spent }]}
        />
        <Trend
          title="Eggs collected and sold" state={eggDays} {...eggChart}
          lines={[{ name: "Collected", color: COLORS.gold, value: collectedOf }, { name: "Sold", color: COLORS.green, value: (d) => d.sold }]}
        />
      </div>

      <Loaded state={overview}>{(o) => <LatestMoney latest={o.latest} />}</Loaded>
      {record.form}
    </div>
  );
}
