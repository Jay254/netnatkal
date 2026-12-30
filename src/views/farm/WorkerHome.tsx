import { useState } from "react";
import { AlertTriangle, Bird, Boxes, Egg, EggOff, Feather, Gift, PackageCheck, PackageMinus, Plus, ShoppingBasket } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { farmDay } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { Card, Task } from "@/components/page/Page";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { Attention, birdsOf, collectedOf, COLORS, eggChart, FlockCard, Head, layingOf, missingTasks, Open, CollectionTask, Stat, StoreStat, traysOf, Trend, useEggDays, useFresh, useRecording } from "./dashboard-parts";
import { amountOf, timeOf, titleOf } from "./egg-entries";
import type { EggDay, EggsNow } from "./eggs-types";
import { count, type Flock } from "./flock-types";
import { healthTasks } from "./health-tasks";
import type { HealthNow } from "./health-types";
import type { WorkerOrder } from "./sales-types";
import type { StoresNow } from "./stores-types";
import { MoveForm } from "./Stores";
import { MyDay, type WorkDays } from "./WorkDay";

function LatestEntries({ day }: { day: EggDay }) {
  const entries = day.entries.filter((e) => !e.voided).slice(0, 7);
  return (
    <Card title="Latest entries" sub="In and out of the store today" link={{ to: "/farm/eggs", label: "Open eggs" }}>
      {entries.length === 0 ? <p className="fa-note">Nothing recorded today yet.</p> : (
        <div className="db-tbl">
          <table>
            <thead><tr><th>When</th><th>What</th><th className="wide">Entered by</th><th className="n">Eggs</th></tr></thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}><td className="t">{timeOf(e.happenedAt)}</td><td><b>{titleOf(e)}</b><span className="small">{e.enteredBy}</span></td><td className="wide">{e.enteredBy}</td><td className="n">{amountOf(e)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** A farm worker's day: start work, record what happens, see what comes next. No money anywhere. */
export default function WorkerHome() {
  const flock = useLoad<Flock>(farmApi, "/flock");
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const eggDays = useEggDays();
  const day = useLoad<EggDay>(farmApi, `/eggs/days/${farmDay()}`);
  const work = useLoad<WorkDays>(farmApi, "/attendance");
  const health = useLoad<HealthNow>(farmApi, "/health");
  const orders = useLoad<{ orders: WorkerOrder[] }>(farmApi, "/orders");
  const stores = useLoad<StoresNow>(farmApi, "/stores");
  const fresh = useFresh(flock, eggs, eggDays, day, work, health, orders, stores);
  const [using, setUsing] = useState(false);
  const onEggs = () => { void eggs.reload(); void eggDays.reload(); void day.reload(); };
  const record = useRecording({ eggs: eggs.data, flock: flock.data, onEggs, onFlock: () => void flock.reload() });
  const waiting = orders.data?.orders ?? [];
  const low = stores.data?.items.filter((i) => i.low).map((i) => i.name) ?? [];
  const f = flock.data, days = eggDays.data?.days, now = days?.at(-1), yesterday = days?.at(-2);

  return (
    <div className="fa db work">
      <Head about="Here's your work for today." fresh={fresh}>
        <button type="button" className="btn btn-primary" disabled={!record.ready} onClick={() => record.open("collect")}><Plus size={16} aria-hidden="true" /> Record collection</button>
        <button type="button" className="btn btn-primary" disabled={!record.ready} onClick={() => record.open("death")}><Feather size={16} aria-hidden="true" /> Record dead birds</button>
        <button type="button" className="btn btn-ghost" disabled={!record.ready} onClick={() => record.open("out")}><PackageMinus size={16} aria-hidden="true" /> Broken, given or eaten</button>
        <button type="button" className="btn btn-ghost" disabled={!stores.data?.items.some((i) => i.active)} onClick={() => setUsing(true)}><Boxes size={16} aria-hidden="true" /> Record supplies</button>
      </Head>

      <div className="db-stats">
        <Stat label="Collected today" icon={Egg} tone="green" {...(now ? traysOf(collectedOf(now)) : { value: "-" })} meta={yesterday ? `Yesterday: ${formatEggs(collectedOf(yesterday))}` : eggDays.error || "\u00a0"} to="/farm/eggs" link="View collections" />
        <StoreStat eggs={eggs} />
        <Stat label="Broken today" icon={EggOff} tone="teal" value={now ? count(now.broken) : "-"} suffix={now && (now.broken === 1 ? "egg" : "eggs")} meta={yesterday ? `Yesterday: ${count(yesterday.broken)}` : eggDays.error || "\u00a0"} to="/farm/eggs" link="View the record" />
        <Stat label="Birds" icon={Bird} tone="navy" value={f ? count(birdsOf(f)) : "-"} meta={f ? `${count(layingOf(f))} laying · ${count(birdsOf(f) - layingOf(f))} not laying` : flock.error || "\u00a0"} to="/farm/flock" link="View flock" />
      </div>

      <div className="db-main">
        <div className="db-col">
          <Trend
            title="Eggs collected" sub="Good eggs each day" state={eggDays} {...eggChart}
            lines={[{ name: "Collected", color: COLORS.gold, value: collectedOf }]}
            totals={(sum) => [
              { label: "Collected", icon: Egg, value: formatEggs(sum(collectedOf)) }, { label: "Sold", icon: ShoppingBasket, value: formatEggs(sum((d) => d.sold)) },
              { label: "Broken", icon: EggOff, value: formatEggs(sum((d) => d.broken)) }, { label: "Given or eaten", icon: Gift, value: formatEggs(sum((d) => d.given)) },
            ]}
          />
          <Loaded state={day}>{(d) => <LatestEntries day={d} />}</Loaded>
          {f && <FlockCard flock={f} />}
        </div>

        <aside className="db-col db-side" aria-label="What needs you">
          {work.data && <MyDay days={work.data} onChanged={work.reload} />}
          <Attention
            title="To do now" sub="What is waiting on the farm" sources={[{ name: "the eggs", state: eggs }, { name: "vaccines and medicines", state: health }, { name: "orders", state: orders }, { name: "the stores", state: stores }]}
            tasks={[
              ...healthTasks(health.data, "worker"),
              ...missingTasks(eggs.data, record.open),
              waiting.length > 0 && <Task key="orders" icon={PackageCheck} tone="gold" title="Orders to hand over" count={waiting.length} text={`${waiting.slice(0, 3).map((o) => `${o.customerName}: ${formatEggs(o.eggs)}`).join(". ")}${waiting.length > 3 ? `. And ${waiting.length - 3} more` : ""}.`}><Open to="/farm/orders">Open orders</Open></Task>,
              low.length > 0 && <Task key="low" icon={AlertTriangle} tone="red" title="Supplies running low" count={low.length} text={`${low.join(", ")}. Tell the manager.`} />,
            ]}
          />
          {eggs.data && <section className="fa-card tasks" aria-label="Today"><CollectionTask eggs={eggs.data} open={record.open} /></section>}
        </aside>
      </div>
      {record.form}
      {using && stores.data && <MoveForm stores={stores.data} onClose={() => setUsing(false)} onSaved={() => { setUsing(false); void stores.reload(); }} />}
    </div>
  );
}
