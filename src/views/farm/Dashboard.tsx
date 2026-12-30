import { useState } from "react";
import { ArrowUpRight, Bird, CheckCircle2, ChevronRight, Circle, ClipboardCheck, Egg, EggOff, Feather, FlaskConical, PencilLine, Sun, Sunset, Tag } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { addDays, farmDay, toFarmInput } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { Card, PageHeader, StatTile, StatTiles, Task } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { Link } from "@/lib/router";
import { farmApi } from "@/services/api";
import { MiniCage } from "./CageMap";
import CollectEggs from "./CollectEggs";
import EggPanel from "./EggPanel";
import { amountOf, ENTRY_ICONS, timeOf, titleOf } from "./egg-entries";
import type { EggDay, EggsNow } from "./eggs-types";
import GiftsWaiting from "./GiftsWaiting";
import { healthTasks } from "./health-tasks";
import type { HealthNow } from "./health-types";
import { MoneyChart, moneyTasks, SoldTile } from "./MoneyToday";
import type { Waiting } from "./reports-types";
import RecordEvent from "./RecordEvent";
import { cellsOf, count, kes, type Flock } from "./flock-types";

type Checklist = { price: boolean; eggs: boolean; business: boolean; team: boolean; demoData: boolean };
type PriceNow = { current: { perCrate: number; perLooseEgg: number; effectiveFrom: string } | null };

function GetReady({ flock }: { flock: Flock }) {
  const checklist = useLoad<Checklist>(farmApi, "/settings/checklist");
  if (!checklist.data) return null;
  const { price, business, team, eggs, demoData } = checklist.data;
  const own = flock.groups.filter((g) => !g.demo);
  const steps = [
    { done: price, label: "Set the egg price", to: "/farm/settings" },
    { done: business, label: "Add the farm's phone and location", to: "/farm/settings" },
    { done: own.length > 0, label: "Add your flock groups", to: "/farm/flock" },
    { done: own.length > 0 && own.every((g) => g.birds > 0 && !g.provisional), label: "Count the birds in every group", to: "/farm/flock" },
    { done: eggs, label: "Count the eggs in the store", to: "/farm/eggs" },
    { done: team, label: "Add your staff", to: "/farm/staff" },
  ];
  const done = steps.filter((s) => s.done).length;
  return (
    <>
      {done < steps.length && (
        <Card title="Get ready" sub={`${done} of ${steps.length} done`}>
          <div className="fa-meter" aria-hidden="true"><span style={{ width: `${(done / steps.length) * 100}%` }} /></div>
          <ul className="fa-steps">
            {steps.map((s) => (
              <li key={s.label}>
                <Link to={s.to} className={s.done ? "done" : ""}>
                  {s.done ? <CheckCircle2 aria-label="Done" /> : <Circle aria-label="To do" />}<span>{s.label}</span><ChevronRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {demoData && <p className="fa-demo"><FlaskConical size={20} aria-hidden="true" /> <span><b>Demo data is loaded.</b> Remove it before real work starts.</span></p>}
    </>
  );
}

function PriceTile() {
  const price = useLoad<PriceNow>(farmApi, "/settings/price");
  const now = price.data?.current;
  return <StatTile label="Egg price" icon={Tag} tone="navy" value={now ? kes(now.perCrate) : "-"} hint={now ? `a tray. One egg is ${kes(now.perLooseEgg)}` : price.data ? "No price set yet" : price.error || "Loading"} />;
}

/** Each group as a small drawing of its cages, which opens it. */
function FlockCard({ flock }: { flock: Flock }) {
  return (
    <Card title="Birds" sub="Tap a group to open it" link={{ to: "/farm/flock", label: "Open flock" }}>
      {flock.groups.length === 0 ? <p className="fa-note">No birds yet.</p> : (
        <ul className="fa-groups">
          {flock.groups.map((g) => (
            <li key={g.id}><Link to={`/farm/flock#${g.id}`}><MiniCage cells={cellsOf(g, flock.places)} /><span>{g.name}<b>{count(g.birds)}</b></span></Link></li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const hour = () => Number(toFarmInput().slice(11, 13));
const greeting = () => (hour() < 12 ? "Good morning" : hour() < 17 ? "Good afternoon" : "Good evening");

/** Only what somebody still has to do. */
function Attention({ eggs, flock, manages, onSaved }: { eggs: EggsNow; flock: Flock; manages: boolean; onSaved: () => void }) {
  const waiting = useLoad<Waiting>(farmApi, manages ? "/reports/waiting" : null);
  const { user } = useStaff();
  const health = useLoad<HealthNow>(farmApi, "/health");
  const [collecting, setCollecting] = useState(false);
  const missing = (session: "morning" | "afternoon", by: number) => hour() >= by && !eggs.collections.some((c) => c.collection?.session === session);
  const guesses = flock.groups.filter((g) => g.provisional);
  const record = <button type="button" className="f-btn" onClick={() => setCollecting(true)}>Record it</button>;
  const tasks = [
    ...healthTasks(health.data, user!.role),
    ...moneyTasks(waiting.data),
    missing("morning", 12) && <Task key="m" icon={Sun} tone="gold" title="Morning eggs not recorded" text="If they were collected, enter them now.">{record}</Task>,
    missing("afternoon", 18) && <Task key="a" icon={Sunset} tone="gold" title="Afternoon eggs not recorded" text="If they were collected, enter them now.">{record}</Task>,
    manages && !eggs.lastCount && <Task key="s" icon={ClipboardCheck} tone="teal" title="Store not counted yet" text="The first count is where the egg record starts."><Link to="/farm/eggs" className="f-btn">Open eggs <ArrowUpRight size={16} aria-hidden="true" /></Link></Task>,
    manages && guesses.length > 0 && <Task key="g" icon={PencilLine} tone="navy" title="Bird counts to confirm" count={guesses.length} text={`Nobody has counted ${guesses.map((g) => g.name).join(", ")} yet.`}><Link to="/farm/flock" className="f-btn">Open flock <ArrowUpRight size={16} aria-hidden="true" /></Link></Task>,
  ].filter(Boolean);
  return (
    <Card title="Needs attention" flush={tasks.length > 0}>
      {waiting.error && <p className="fa-note">Couldn&apos;t check orders and payments. {waiting.error}</p>}
      {health.error && <p className="fa-note">Couldn&apos;t check vaccines and medicines. {health.error}</p>}
      {tasks.length ? tasks : <p className="fa-allgood"><CheckCircle2 size={20} aria-hidden="true" /> Nothing is waiting.</p>}
      {collecting && <CollectEggs eggs={eggs} flock={flock} onClose={() => setCollecting(false)} onSaved={() => { setCollecting(false); onSaved(); }} />}
    </Card>
  );
}

function Latest({ day }: { day: EggDay }) {
  const entries = day.entries.filter((e) => !e.voided).slice(0, 6);
  return (
    <Card title="Latest entries" sub="In and out of the store today" link={{ to: "/farm/eggs", label: "See all" }} flush={entries.length > 0}>
      {entries.length === 0 ? <p className="fa-note">Nothing recorded today yet.</p> : (
        <ul className="fa-tx">
          {entries.map((e) => {
            const Icon = ENTRY_ICONS[e.type];
            return <li key={e.id}><span className={`fa-icon ${e.type}`}><Icon size={18} aria-hidden="true" /></span><div><b>{titleOf(e)}</b><span>{timeOf(e.happenedAt)}, {e.enteredBy}</span></div><strong className={e.type === "collected" ? "in" : ""}>{amountOf(e)}</strong></li>;
          })}
        </ul>
      )}
    </Card>
  );
}

/** The first page after signing in. */
export default function Dashboard() {
  const { user } = useStaff();
  const [today] = useState(farmDay);
  const flock = useLoad<Flock>(farmApi, "/flock");
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const day = useLoad<EggDay>(farmApi, `/eggs/days/${today}`);
  const before = useLoad<EggDay>(farmApi, `/eggs/days/${addDays(today, -1)}`);
  const [recording, setRecording] = useState(false);
  if (!user) return null;
  const manages = user.role !== "worker";
  const saved = () => {
    void eggs.reload();
    void day.reload();
  };

  return (
    <div className="fa">
      <PageHeader
        greeting eyebrow={new Date().toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        title={`${greeting()}, ${user.name.split(" ")[0]}`} subtitle="Here's how the farm is doing."
      />
      <Loaded state={flock}>
        {(data) => {
          const total = data.groups.reduce((n, g) => n + g.birds, 0);
          return (
            <>
              <div className="fa-lead-grid fa-board">
                <div className="fa-col">
                  <Loaded state={eggs}>{(e) => <EggPanel eggs={e} flock={data} onSaved={saved} />}</Loaded>
                  {total > 0 && (
                    <button type="button" className="fa-do" onClick={() => setRecording(true)}>
                      <span className="fa-icon death"><Feather size={24} aria-hidden="true" /></span><span><b>Record dead birds</b><small>As soon as you find them</small></span><ChevronRight aria-hidden="true" />
                    </button>
                  )}
                  {user.role === "owner" && <div className="fa-col later"><MoneyChart /></div>}
                  <div className="fa-col later"><Loaded state={day}>{(d) => <Latest day={d} />}</Loaded><FlockCard flock={data} /></div>
                </div>
                <div className="fa-col">
                  <StatTiles cols={2}>
                    {manages && <SoldTile />}
                    <StatTile label="Collected today" icon={Egg} tone="gold" value={day.data ? formatEggs(day.data.collected + day.data.collectedHeld) : "-"} hint={before.data ? `Yesterday: ${formatEggs(before.data.collected + before.data.collectedHeld)}` : undefined} />
                    {!manages && <StatTile label="Broken today" icon={EggOff} tone="gray" value={day.data ? formatEggs(day.data.broken + day.data.brokenAtCollection) : "-"} hint={day.data ? `${day.data.brokenAtCollection} while collecting` : undefined} />}
                    <StatTile label="Birds on the farm" icon={Bird} tone="teal" value={count(total)} hint={`${count(data.groups.reduce((n, g) => n + g.laying, 0))} laying`} />
                    {manages
                      ? <PriceTile />
                      : <StatTile label="Given or eaten today" icon={Tag} tone="navy" value={day.data ? formatEggs(day.data.gifts + day.data.homeUse) : "-"} hint="Not sold" />}
                  </StatTiles>
                  <Loaded state={eggs}>
                    {(e) => <><GiftsWaiting gifts={e.giftsWaiting} onDone={saved} /><Attention eggs={e} flock={data} manages={manages} onSaved={saved} /></>}
                  </Loaded>
                  {user.role === "owner" && <div className="fa-col later"><GetReady flock={data} /></div>}
                </div>
              </div>
              {recording && <RecordEvent flock={data} type="death" onClose={() => setRecording(false)} onSaved={() => { setRecording(false); void flock.reload(); }} />}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
