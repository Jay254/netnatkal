import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, CheckCircle2, ClipboardCheck, Egg, PencilLine, Users, type LucideIcon } from "lucide-react";
import { formatEggs, modeOn, splitEggs, EGGS_PER_TRAY } from "@shared/eggs";
import { addDays, farmDay, toFarmInput } from "@shared/time";
import { Loaded } from "@/components/form/States";
import LineChart, { type Line } from "@/components/page/LineChart";
import { Card, Segmented, Task, type Tone } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { MiniCage } from "./CageMap";
import CollectEggs from "./CollectEggs";
import CountStore from "./CountStore";
import { timeOf } from "./egg-entries";
import type { EggRow, EggsNow, EggTableData } from "./eggs-types";
import EggsOut from "./EggsOut";
import { cellsOf, count, type Flock } from "./flock-types";
import { dayLabel } from "./parts";
import RecordEvent from "./RecordEvent";
import type { WorkDays } from "./WorkDay";

/* Pieces of the three dashboards. What each role sees, and in which order, is in OwnerHome, ManagerHome and WorkerHome. */

type Loading<T> = ReturnType<typeof useLoad<T>>;

export const COLORS = { green: "#1F7A4D", gold: "#C98A0B" };
export const farmHour = () => Number(toFarmInput().slice(11, 13));
export const birdsOf = (flock: Flock) => flock.groups.reduce((n, g) => n + g.birds, 0);
export const layingOf = (flock: Flock) => flock.groups.reduce((n, g) => n + g.laying, 0);
const greeting = () => (farmHour() < 12 ? "Good morning" : farmHour() < 17 ? "Good afternoon" : "Good evening");
/** Keeps "7 eggs" together when a line is too short. */
const together = (text: string) => text.replace(/(\d) (?=egg|tray)/g, "$1\u00a0");
const STALE_MS = 60_000;

/** Loads everything again when somebody comes back to the page, or taps the time. It doesn't keep asking, so an open page doesn't keep the database running. */
export function useFresh(...loads: { reload: () => Promise<void> }[]) {
  const [at, setAt] = useState(() => Date.now());
  const last = useRef(at);
  const all = useRef(loads);
  useEffect(() => { all.current = loads; });
  const refresh = useCallback(() => {
    last.current = Date.now();
    void Promise.all(all.current.map((l) => l.reload())).then(() => setAt(Date.now()));
  }, []);
  useEffect(() => {
    const back = () => { if (!document.hidden && Date.now() - last.current > STALE_MS) refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [refresh]);
  return { at, refresh };
}

export function Head({ about, fresh, children }: { about: string; fresh: ReturnType<typeof useFresh>; children: ReactNode }) {
  const { user } = useStaff();
  return (
    <header className="db-head">
      <div>
        <p className="db-eyebrow">{new Date().toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        <h1 className="db-title">{greeting()}, {user!.name.split(" ")[0]}</h1>
        <div className="db-sub">{about} <button type="button" className="db-fresh" onClick={fresh.refresh} title="Load it again">Updated: {timeOf(new Date(fresh.at).toISOString())}</button></div>
      </div>
      <div className="db-actions">{children}</div>
    </header>
  );
}

export function Stat({ label, value, prefix, suffix, meta, icon: Icon, tone, to, link }: {
  label: string; value: ReactNode; prefix?: string; suffix?: string; meta: ReactNode; icon: LucideIcon; tone: Tone; to: string; link: string;
}) {
  return (
    <div className="db-stat">
      <div className="db-stat-top">
        <div><p className="db-stat-label">{label}</p><p className="db-stat-value">{prefix && <small>{prefix}</small>}{value}{suffix && <small className="after">{together(suffix)}</small>}</p></div>
        <span className={`db-chip tone-${tone}`} aria-hidden="true"><Icon size={21} /></span>
      </div>
      <div className="db-stat-meta">{meta}</div>
      <Link to={to} className="db-link">{link} <ArrowUpRight size={14} aria-hidden="true" /></Link>
    </div>
  );
}
/** Trays large, the eggs of a part tray small. */
export const traysOf = (eggs: number) => {
  const { trays, loose } = splitEggs(Math.abs(eggs));
  return { prefix: eggs < 0 ? "below zero by" : undefined, value: count(trays), suffix: `${trays === 1 ? "tray" : "trays"}${loose ? ` + ${loose} ${loose === 1 ? "egg" : "eggs"}` : ""}` };
};

/** What is in the store, the same for every role. */
export function StoreStat({ eggs }: { eggs: Loading<EggsNow> }) {
  const e = eggs.data;
  return (
    <Stat
      label="Eggs in the store" icon={Egg} tone="gold" to="/farm/eggs" link="View eggs" {...(e ? traysOf(e.stock) : { value: "-" })}
      meta={!e ? eggs.error || "\u00a0" : <>
        {e.lastCount ? <span>Last count: {dayLabel(farmDay(new Date(e.lastCount.at)))} · {e.lastCount.by}</span> : <><span>Last count: none</span><span>Figure: estimate</span></>}
        {e.held > 0 && <span>Held back: {formatEggs(e.held)}</span>}
      </>}
    />
  );
}

type Form = "collect" | "out" | "count" | "death";
/** The forms people open from the dashboard. `open` shows one, `form` is where it appears. */
export function useRecording({ eggs, flock, onEggs, onFlock }: { eggs: EggsNow | null; flock: Flock | null; onEggs: () => void; onFlock: () => void }) {
  const [form, open] = useState<Form | null>(null);
  const close = () => open(null);
  const saved = (then: () => void) => () => { close(); then(); };
  const show = () => {
    if (!form || !eggs || !flock) return null;
    if (form === "death") return <RecordEvent flock={flock} type="death" onClose={close} onSaved={saved(onFlock)} />;
    if (form === "out") return <EggsOut eggs={eggs} onClose={close} onSaved={saved(onEggs)} />;
    if (form === "count") return <CountStore eggs={eggs} onClose={close} onSaved={saved(onEggs)} />;
    return <CollectEggs eggs={eggs} flock={flock} onClose={close} onSaved={saved(onEggs)} />;
  };
  return { open, form: show(), ready: Boolean(eggs && flock) };
}

const SPANS = ["7", "14", "30"] as const;
type Span = (typeof SPANS)[number];
export type Total = { label: string; icon: LucideIcon; value: string };

/** A chart of the last 30 days or fewer, its legend, and (when `totals` is given) a line of totals below. */
export function Trend<Row extends { day: string }>({ title, sub, state, lines, totals, format, unit }: {
  title: string; sub?: string; state: { data: { days: Row[] } | null; error: string; reload: () => Promise<void> };
  lines: { name: string; color: string; value: (r: Row) => number }[]; totals?: (sum: (value: (r: Row) => number) => number) => Total[]; format: (n: number) => string; unit?: number;
}) {
  const [span, setSpan] = useState<Span>("14");
  return (
    <Card title={title} sub={sub} side={<Segmented label="How many days" value={span} onChange={setSpan} options={SPANS.map((n) => ({ value: n, label: `${n} days` }))} />}>
      <Loaded state={state}>
        {({ days }) => {
          const shown = days.slice(-Number(span));
          const sum = (value: (r: Row) => number) => shown.reduce((n, r) => n + value(r), 0);
          const drawn: Line[] = lines.map((l) => ({ name: l.name, color: l.color, values: shown.map(l.value) }));
          return (
            <>
              <div className="db-legend">{lines.map((l) => <span key={l.name}><i style={{ background: l.color }} />{l.name}: {format(sum(l.value))}</span>)}</div>
              <LineChart label={title} days={shown.map((r) => ({ short: dayLabel(r.day), long: dayLabel(r.day, { weekday: "short", day: "numeric", month: "long" }) }))} lines={drawn} format={format} unit={unit} />
              {totals && <div className="db-kpis">{totals(sum).map(({ label, icon: Icon, value }) => <p key={label}><span><Icon size={14} aria-hidden="true" /> {label}</span><b>{together(value)}</b></p>)}</div>}
            </>
          );
        }}
      </Loaded>
    </Card>
  );
}
export const useEggDays = () => useLoad<EggTableData>(farmApi, `/eggs/table?from=${addDays(farmDay(), -29)}&to=${farmDay()}`);
export const collectedOf = (r: EggRow) => r.collected;
export const eggChart = { unit: EGGS_PER_TRAY, format: formatEggs };

export const Open = ({ to, children }: { to: string; children: string }) => <Link to={to} className="f-btn">{children} <ArrowUpRight size={16} aria-hidden="true" /></Link>;

/** Today's eggs, when they should have been entered by now. */
export function missingTasks(eggs: EggsNow | null, open: (form: "collect") => void) {
  return [eggs && farmHour() >= 16 && !eggs.collections.length && <Task key="eggs" icon={Egg} tone="gold" title="Today's collection: not recorded"><button type="button" className="f-btn" onClick={() => open("collect")}>Record collection</button></Task>];
}

/** Counts the owner and manager still have to make. */
export function countTasks(eggs: EggsNow | null, flock: Flock | null) {
  const guesses = flock?.groups.filter((g) => g.provisional) ?? [];
  return [
    eggs && !eggs.lastCount && <Task key="s" icon={ClipboardCheck} tone="teal" title="Store not counted yet" text="The first count is where the egg record starts."><Open to="/farm/eggs">Open eggs</Open></Task>,
    guesses.length > 0 && <Task key="g" icon={PencilLine} tone="teal" title="Bird counts to confirm" count={guesses.length} text={`Nobody has counted ${guesses.map((g) => g.name).join(", ")} yet.`}><Open to="/farm/flock">Open flock</Open></Task>,
  ];
}

/** Only what somebody still has to do. `sources` are what the tasks come from: "nothing is waiting" is only said once all have answered. */
export function Attention({ title = "Needs attention", sub, tasks, sources }: { title?: string; sub: string; tasks: ReactNode[]; sources: { name: string; state: { data: unknown; error: string } }[] }) {
  const shown = tasks.filter(Boolean);
  const failed = sources.filter(({ state }) => state.error);
  const checking = sources.some(({ state }) => !state.data && !state.error);
  return (
    <Card title={title} sub={sub} flush={shown.length > 0}>
      {failed.map(({ name, state }) => <p key={name} className="fa-note">Couldn&apos;t check {name}. {state.error}</p>)}
      {shown.length > 0 ? shown
        : checking ? <p className="fa-note" role="status">Checking…</p>
        : failed.length === 0 && <p className="fa-allgood"><CheckCircle2 size={20} aria-hidden="true" /> Nothing is waiting.</p>}
    </Card>
  );
}

export function Meter({ done, of }: { done: number; of: number }) {
  return <><div className="fa-meter" aria-hidden="true"><span style={{ width: `${of ? (done / of) * 100 : 0}%` }} /></div><b>{done} of {of}</b></>;
}

/** Today's collection: once for the farm, or once for each group where they are counted apart. */
export function CollectionTask({ eggs, open }: { eggs: EggsNow; open: (form: "collect") => void }) {
  const done = eggs.collections.map((c) => c.collection!);
  const perGroup = modeOn(eggs.day, eggs.modes) === "per_group";
  const text = done.length ? `${done.map((c) => `${c.group ? `${c.group}: ` : ""}${formatEggs(c.good)}`).join(". ")}.` : "Not recorded yet.";
  return (
    <Task icon={Egg} tone="gold" title="Today's collection" text={text}>
      {(!done.length || perGroup) && <button type="button" className="f-btn" onClick={() => open("collect")}>{done.length ? "Record another group" : "Record today's eggs"}</button>}
    </Task>
  );
}

const names = (list: string[]) => `${list.slice(0, 4).join(", ")}${list.length > 4 ? ` and ${list.length - 4} more` : ""}`;
/** Who has started work today. The owner is left out: they come and go. */
export function TeamTask({ days, owner }: { days: WorkDays; owner: boolean }) {
  const team = days.people.filter((p) => p.role !== "owner").map((p) => ({ name: p.name, row: days.rows.find((r) => r.staffId === p.id && r.day === days.today) }));
  const here = team.filter((p) => p.row && !p.row.outAt), gone = team.filter((p) => p.row?.outAt), absent = team.filter((p) => !p.row);
  const text = [
    here.length > 0 && `At work: ${names(here.map((p) => `${p.name} since ${timeOf(p.row!.inAt)}`))}`,
    gone.length > 0 && `Finished: ${names(gone.map((p) => p.name))}`,
    absent.length > 0 && `Not started: ${names(absent.map((p) => p.name))}`,
  ].filter(Boolean).join(". ");
  return (
    <Task icon={Users} tone="teal" title="Team at work" text={team.length ? `${text}.` : "No staff accounts yet."}>
      {team.length > 0 && <Meter done={here.length} of={team.length} />}
      {team.length > 0 ? <Open to="/farm/attendance">Attendance</Open> : owner && <Open to="/farm/staff">Add your staff</Open>}
    </Task>
  );
}

/** Each group as a small drawing of its cages, which opens it. */
export function FlockCard({ flock }: { flock: Flock }) {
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
