import { Banknote, Bird, ClipboardCheck, Coins, Egg, EggOff, Feather, Gift, PackageCheck, Plus, ShoppingBasket, Tag } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { invoiceNo } from "@shared/sales";
import { farmDay } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { PersonCell } from "@/components/page/DataTable";
import { Card, Task } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { Attention, birdsOf, collectedOf, COLORS, countTasks, eggChart, farmHour, Head, layingOf, missingTasks, Open, CollectionTask, Stat, TeamTask, traysOf, Trend, useEggDays, useFresh, useRecording } from "./dashboard-parts";
import { timeOf } from "./egg-entries";
import type { EggsNow } from "./eggs-types";
import { count, kes, type Flock } from "./flock-types";
import GiftsWaiting from "./GiftsWaiting";
import { healthTasks } from "./health-tasks";
import type { HealthNow } from "./health-types";
import { moneyTasks } from "./MoneyToday";
import type { Report, Waiting } from "./reports-types";
import { paidWith, type Counter } from "./sales-types";
import { MyDay, type WorkDays } from "./WorkDay";

type CashBox = { box: { expected: number }; lastAt: string | null };

function SalesToday({ sales }: { sales: Counter["latest"] }) {
  return (
    <Card title="Sales today" sub="The latest first" link={{ to: "/farm/sales", label: "Open sales" }}>
      {sales.length === 0 ? <p className="fa-note">Nothing sold yet today.</p> : (
        <div className="db-tbl">
          <table>
            <thead><tr><th>When</th><th>Who</th><th className="wide">Eggs</th><th className="wide">Method</th><th className="wide">Invoice</th><th className="n">Amount</th></tr></thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td className="t">{timeOf(s.paidAt ?? s.happenedAt)}</td>
                  <td><PersonCell name={s.customerName} extra={<span className="small">{formatEggs(s.eggs)}, {paidWith(s)}</span>} /></td>
                  <td className="wide t">{formatEggs(s.eggs)}</td>
                  <td className="wide"><span className="pill pill-green">{paidWith(s) || "-"}</span></td>
                  <td className="wide mono"><Link to={`/farm/sales/${s.id}`}>{s.number === null ? "View" : invoiceNo(s.number)}</Link></td>
                  <td className="n">{kes(s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** The manager's day: today's selling and cash, what waits for an answer, and who is at work. */
export default function ManagerHome() {
  const flock = useLoad<Flock>(farmApi, "/flock");
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const eggDays = useEggDays();
  const waiting = useLoad<Waiting>(farmApi, "/reports/waiting");
  const health = useLoad<HealthNow>(farmApi, "/health");
  const report = useLoad<Report>(farmApi, "/reports");
  const counter = useLoad<Counter>(farmApi, "/sales/counter");
  const cash = useLoad<CashBox>(farmApi, "/closes");
  const work = useLoad<WorkDays>(farmApi, `/attendance?from=${farmDay()}&to=${farmDay()}`);
  const fresh = useFresh(flock, eggs, eggDays, waiting, health, report, counter, cash, work);
  // Counting and collecting change what is free to sell.
  const onEggs = () => { void eggs.reload(); void eggDays.reload(); void counter.reload(); };
  const record = useRecording({ eggs: eggs.data, flock: flock.data, onEggs, onFlock: () => void flock.reload() });
  const f = flock.data, r = report.data, c = counter.data, box = cash.data;
  const notClosed = box && farmHour() >= 17 && (!box.lastAt || farmDay(new Date(box.lastAt)) !== farmDay());
  const kept = c ? c.paidWaiting + c.reserved : 0;

  return (
    <div className="fa db">
      <Head about="Here's what needs you today." fresh={fresh}>
        <Link to="/farm/sell" className="btn btn-primary"><ShoppingBasket size={16} aria-hidden="true" /> Sell eggs</Link>
        <button type="button" className="btn btn-primary" disabled={!record.ready} onClick={() => record.open("collect")}><Plus size={16} aria-hidden="true" /> Record collection</button>
        <button type="button" className="btn btn-ghost" disabled={!record.ready} onClick={() => record.open("death")}><Feather size={16} aria-hidden="true" /> Record dead birds</button>
        <button type="button" className="btn btn-ghost" disabled={!record.ready} onClick={() => record.open("count")}><ClipboardCheck size={16} aria-hidden="true" /> Count the store</button>
      </Head>

      <div className="db-stats">
        <Stat label="Sold today" icon={ShoppingBasket} tone="green" prefix={r ? "KES" : undefined} value={r ? count(r.money.income) : "-"} meta={r ? `${r.sales.count} ${r.sales.count === 1 ? "sale" : "sales"} · ${formatEggs(r.sales.eggs)}` : report.error || "\u00a0"} to="/farm/sales" link="View sales" />
        <Stat label="Cash box" icon={Banknote} tone="teal" prefix={box ? "KES" : undefined} value={box ? count(box.box.expected) : "-"} meta={box ? "Should be in it now" : cash.error || "\u00a0"} to="/farm/sales" link="Count it" />
        <Stat label="Free to sell" icon={PackageCheck} tone="gold" {...(c ? traysOf(Math.max(0, c.free)) : { value: "-" })} meta={c ? (kept > 0 ? `${formatEggs(kept)} kept for orders` : "Nothing kept for orders") : counter.error || "\u00a0"} to="/farm/eggs" link="View eggs" />
        <Stat label="Birds" icon={Bird} tone="navy" value={f ? count(birdsOf(f)) : "-"} meta={f ? `${count(layingOf(f))} laying · ${count(birdsOf(f) - layingOf(f))} not laying` : flock.error || "\u00a0"} to="/farm/flock" link="View flock" />
      </div>

      <div className="db-main">
        <div className="db-col">
          <Trend
            title="Eggs collected and sold" sub="Good eggs, against what left with customers" state={eggDays} {...eggChart}
            lines={[{ name: "Collected", color: COLORS.gold, value: collectedOf }, { name: "Sold", color: COLORS.green, value: (d) => d.sold }]}
            totals={(sum) => [
              { label: "Collected", icon: Egg, value: formatEggs(sum(collectedOf)) }, { label: "Sold", icon: ShoppingBasket, value: formatEggs(sum((d) => d.sold)) },
              { label: "Broken", icon: EggOff, value: formatEggs(sum((d) => d.broken)) }, { label: "Given or eaten", icon: Gift, value: formatEggs(sum((d) => d.given)) },
            ]}
          />
          <Loaded state={counter}>{(data) => <SalesToday sales={data.latest} />}</Loaded>
        </div>

        <aside className="db-col db-side" aria-label="What needs you">
          {work.data && <MyDay days={work.data} onChanged={work.reload} />}
          {eggs.data && <GiftsWaiting gifts={eggs.data.giftsWaiting} onDone={onEggs} />}
          <Attention
            sub="Work waiting for you" sources={[{ name: "the eggs", state: eggs }, { name: "orders and payments", state: waiting }, { name: "vaccines and medicines", state: health }, { name: "the cash box", state: cash }]}
            tasks={[
              ...healthTasks(health.data, "manager"),
              ...moneyTasks(waiting.data),
              ...missingTasks(eggs.data, record.open),
              notClosed && <Task key="close" icon={Coins} tone="navy" title="Cash box not counted today" text={`${kes(box.box.expected)} should be in it.`}><Open to="/farm/sales">Count it</Open></Task>,
              ...countTasks(eggs.data, f),
            ]}
          />
          <section className="fa-card tasks" aria-label="Today">
            {eggs.data && <CollectionTask eggs={eggs.data} open={record.open} />}
            {work.data && <TeamTask days={work.data} owner={false} />}
            {c && <Task icon={Tag} tone="green" title="Egg price" text={c.price ? `${kes(c.price.perCrate)} a tray. One egg is ${kes(c.price.perLooseEgg)}.` : "The owner hasn't set one yet."} />}
          </section>
        </aside>
      </div>
      {record.form}
    </div>
  );
}
