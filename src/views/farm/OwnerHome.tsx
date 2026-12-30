import { Banknote, BarChart3, Bird, CheckCircle2, DollarSign, Egg, EggOff, Feather, FlaskConical, Gift, Plus, Receipt, ShoppingBasket, Smartphone, Tag, TrendingUp, Users } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { invoiceNo } from "@shared/sales";
import { addDays, farmDay } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { PersonCell } from "@/components/page/DataTable";
import { Card, Task } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { Attention, birdsOf, collectedOf, COLORS, countTasks, eggChart, Head, layingOf, Meter, missingTasks, Open, CollectionTask, Stat, StoreStat, TeamTask, Trend, useEggDays, useFresh, useRecording } from "./dashboard-parts";
import { timeOf } from "./egg-entries";
import type { EggsNow } from "./eggs-types";
import { count, kes, type Flock } from "./flock-types";
import GiftsWaiting from "./GiftsWaiting";
import { healthTasks } from "./health-tasks";
import type { HealthNow } from "./health-types";
import { moneyTasks } from "./MoneyToday";
import { dayLabel } from "./parts";
import { moneyIn, type Report, type Waiting } from "./reports-types";
import type { WorkDays } from "./WorkDay";

type Checklist = { price: boolean; eggs: boolean; business: boolean; team: boolean; demoData: boolean };
type PriceNow = { current: { perCrate: number; perLooseEgg: number } | null };
type Movement = { id: string; kind: "in" | "refund" | "spent"; at: string; amount: number; saleId: string | null; who: string; number: number | null; method: string; code: string | null };
type Overview = { revenue: { total: number; cash: number; mpesa: number; sales: number; since: string | null; thisMonth: number }; latest: Movement[] };

const METHOD: Record<string, string> = { cash: "Cash", mpesa: "M-Pesa", bank: "Bank" };
const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${Math.round(n / 1000)}k` : count(n));
const signed = (n: number) => (n < 0 ? `− ${kes(-n)}` : kes(n));

function LatestMoney({ latest }: { latest: Movement[] }) {
  const how = (m: Movement) => (m.kind === "spent" ? "Expense" : m.kind === "refund" ? "Given back" : METHOD[m.method]);
  return (
    <Card title="Latest transactions" sub="Most recent sales and expenses" link={{ to: "/farm/sales", label: "Open sales" }}>
      {latest.length === 0 ? <p className="fa-note">Nothing sold or spent yet.</p> : (
        <div className="db-tbl">
          <table>
            <thead><tr><th>When</th><th>Who</th><th className="wide">Method</th><th className="wide">Reference</th><th className="n">Amount</th></tr></thead>
            <tbody>
              {latest.map((m) => (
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

/** What is left before the farm can rely on the app: one step at a time. */
function ReadyTasks({ list, flock }: { list: Checklist; flock: Flock }) {
  const own = flock.groups.filter((g) => !g.demo);
  const steps = [
    { done: list.price, label: "Set the egg price", to: "/farm/settings" },
    { done: list.business, label: "Add the farm's phone and location", to: "/farm/settings" },
    { done: own.length > 0, label: "Add your flock groups", to: "/farm/flock" },
    { done: own.length > 0 && own.every((g) => g.birds > 0 && !g.provisional), label: "Count the birds in every group", to: "/farm/flock" },
    { done: list.eggs, label: "Count the eggs in the store", to: "/farm/eggs" },
    { done: list.team, label: "Add your staff", to: "/farm/staff" },
  ];
  const next = steps.find((s) => !s.done);
  return (
    <>
      {next && <Task icon={CheckCircle2} tone="green" title="Get ready" text={`Next: ${next.label.charAt(0).toLowerCase()}${next.label.slice(1)}.`}><Meter done={steps.filter((s) => s.done).length} of={steps.length} /><Open to={next.to}>Do it</Open></Task>}
      {list.demoData && <Task icon={FlaskConical} tone="gold" title="Demo data is loaded." text="Remove it before real work starts." />}
    </>
  );
}

/** The owner's view: how the business is doing, what needs a decision, and who is at work. */
export default function OwnerHome() {
  const today = farmDay();
  const flock = useLoad<Flock>(farmApi, "/flock");
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const overview = useLoad<Overview>(farmApi, "/reports/overview");
  const report = useLoad<Report>(farmApi, `/reports?from=${addDays(today, -29)}&to=${today}`);
  const eggDays = useEggDays();
  const waiting = useLoad<Waiting>(farmApi, "/reports/waiting");
  const health = useLoad<HealthNow>(farmApi, "/health");
  const price = useLoad<PriceNow>(farmApi, "/settings/price");
  const work = useLoad<WorkDays>(farmApi, `/attendance?from=${today}&to=${today}`);
  const checklist = useLoad<Checklist>(farmApi, "/settings/checklist");
  const fresh = useFresh(flock, eggs, overview, report, eggDays, waiting, health, price, work, checklist);
  const onEggs = () => { void eggs.reload(); void eggDays.reload(); };
  const record = useRecording({ eggs: eggs.data, flock: flock.data, onEggs, onFlock: () => { void flock.reload(); void report.reload(); } });
  const f = flock.data, r = overview.data?.revenue;
  const team = work.data?.people.filter((p) => p.role !== "owner");
  const here = work.data?.rows.filter((row) => row.day === today && !row.outAt && team!.some((p) => p.id === row.staffId)).length;

  return (
    <div className="fa db">
      <Head about="Here's how the farm is doing." fresh={fresh}>
        <Link to="/farm/sell" className="btn btn-primary"><ShoppingBasket size={16} aria-hidden="true" /> Sell eggs</Link>
        <button type="button" className="btn btn-primary" disabled={!record.ready} onClick={() => record.open("collect")}><Plus size={16} aria-hidden="true" /> Record collection</button>
        <button type="button" className="btn btn-ghost" disabled={!record.ready} onClick={() => record.open("death")}><Feather size={16} aria-hidden="true" /> Record dead birds</button>
        <Link to="/farm/reports" className="btn btn-ghost"><BarChart3 size={16} aria-hidden="true" /> Reports</Link>
      </Head>

      <div className="db-stats">
        <Stat label="Birds" icon={Bird} tone="navy" value={f ? count(birdsOf(f)) : "-"} meta={f ? `${count(layingOf(f))} laying · ${count(birdsOf(f) - layingOf(f))} not laying` : flock.error || "\u00a0"} to="/farm/flock" link="View flock" />
        <StoreStat eggs={eggs} />
        <Stat label="Staff" icon={Users} tone="teal" value={team ? count(team.length) : "-"} meta={team ? (team.length ? `${here} at work now` : "No staff accounts yet") : work.error || "\u00a0"} to="/farm/staff" link="View staff" />
        <Stat
          label="Total revenue" icon={DollarSign} tone="green" prefix={r ? "KES" : undefined} value={r ? count(r.total) : "-"} to="/farm/reports" link="View reports"
          meta={!r ? overview.error || "\u00a0" : !r.since ? "Counted from your first sale" : <>
            <span>Since {dayLabel(farmDay(new Date(r.since)), { day: "numeric", month: "short", year: "numeric" })} · {count(r.sales)} {r.sales === 1 ? "sale" : "sales"}</span>
            <span>{kes(r.thisMonth)} this month</span>
            <span className="db-split"><span>Cash <b>{compact(r.cash)}</b></span><span>M-Pesa <b>{compact(r.mpesa)}</b></span></span>
          </>}
        />
      </div>

      <div className="db-main">
        <div className="db-col">
          <Trend
            title="Money in and money spent" sub="Cash and M-Pesa from selling eggs, against what the farm paid out" state={report} format={signed}
            lines={[{ name: "Money in", color: COLORS.green, value: moneyIn }, { name: "Spent", color: COLORS.gold, value: (d) => d.spent }]}
            totals={(sum) => [
              { label: "Cash", icon: Banknote, value: kes(sum((d) => d.cash)) }, { label: "M-Pesa", icon: Smartphone, value: kes(sum((d) => d.mpesa)) },
              { label: "Spent", icon: Receipt, value: kes(sum((d) => d.spent)) }, { label: "Left over", icon: TrendingUp, value: signed(sum((d) => moneyIn(d) - d.spent)) },
            ]}
          />
          <Loaded state={overview}>{(o) => <LatestMoney latest={o.latest} />}</Loaded>
          <Trend
            title="Eggs collected and sold" sub="Good eggs, against what left with customers" state={eggDays} {...eggChart}
            lines={[{ name: "Collected", color: COLORS.gold, value: collectedOf }, { name: "Sold", color: COLORS.green, value: (d) => d.sold }]}
            totals={(sum) => [
              { label: "Collected", icon: Egg, value: formatEggs(sum(collectedOf)) }, { label: "Sold", icon: ShoppingBasket, value: formatEggs(sum((d) => d.sold)) },
              { label: "Broken", icon: EggOff, value: formatEggs(sum((d) => d.broken)) }, { label: "Given or eaten", icon: Gift, value: formatEggs(sum((d) => d.given)) },
            ]}
          />
        </div>

        <aside className="db-col db-side" aria-label="What needs you">
          {eggs.data && <GiftsWaiting gifts={eggs.data.giftsWaiting} onDone={onEggs} />}
          <Attention
            sub="Work waiting for you" sources={[{ name: "the eggs", state: eggs }, { name: "orders and payments", state: waiting }, { name: "vaccines and medicines", state: health }]}
            tasks={[...healthTasks(health.data, "owner"), ...moneyTasks(waiting.data), ...missingTasks(eggs.data, record.open), ...countTasks(eggs.data, f)]}
          />
          <section className="fa-card tasks" aria-label="Today">
            {eggs.data && <CollectionTask eggs={eggs.data} open={record.open} />}
            {work.data && <TeamTask days={work.data} owner />}
            {price.data && <Task icon={Tag} tone="green" title="Egg price" text={price.data.current ? `${kes(price.data.current.perCrate)} a tray. One egg is ${kes(price.data.current.perLooseEgg)}.` : "No price set yet."}><Open to="/farm/settings">Change price</Open></Task>}
            {checklist.data && f && <ReadyTasks list={checklist.data} flock={f} />}
          </section>
        </aside>
      </div>
      {record.form}
    </div>
  );
}
