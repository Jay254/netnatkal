import { useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardCheck, Egg, EggOff, Gift, Home, PenLine, type LucideIcon } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { addDays, dayStart, farmDay, formatMoment } from "@shared/time";
import { Blank, Loaded } from "@/components/form/States";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { Demo } from "./Badges";
import CancelEntry from "./CancelEntry";
import EggPanel from "./EggPanel";
import GiftsWaiting from "./GiftsWaiting";
import { SESSIONS, type EggDay, type EggsNow, type EggType } from "./eggs-types";
import { kes, type Flock } from "./flock-types";

const ICONS: Record<EggType, LucideIcon> = { collected: Egg, broken: EggOff, gift: Gift, home_use: Home, count: ClipboardCheck };
const APPROVAL = { pending: "Waiting for approval", approved: "Approved", declined: "Not approved" };
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-KE", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" });
const signed = (n: number) => (n > 0 ? `+ ${formatEggs(n)}` : n < 0 ? `− ${formatEggs(-n)}` : formatEggs(0));

function dayName(day: string) {
  const today = farmDay();
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return dayStart(day).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", weekday: "long", day: "numeric", month: "long" });
}

function title(e: EggDay["entries"][number]): string {
  switch (e.type) {
    case "collected": return `${SESSIONS[e.collection!.session]} collection${e.collection!.group ? `, ${e.collection!.group}` : ""}`;
    case "broken": return "Broken in the store";
    case "gift": return `Given free to ${e.gift!.recipient}`;
    case "home_use": return "Home use";
    case "count": return e.isOpening ? "First count: the record starts" : "Store counted";
  }
}

function Entry({ e, canCancel, onChanged }: { e: EggDay["entries"][number]; canCancel: boolean; onChanged: () => void }) {
  const Icon = ICONS[e.type];
  const c = e.collection;
  const lateBy = +new Date(e.enteredAt) - +new Date(e.happenedAt);
  return (
    <li className={e.voided ? "off" : ""}>
      <span className={`fa-icon ${e.type}`}><Icon size={22} aria-hidden="true" /></span>
      <div>
        <p className="fe-title"><b>{title(e)}</b><b>{e.type === "count" ? formatEggs(e.counted!) : signed(e.eggs!)}</b></p>
        {e.type === "count" && !e.isOpening && !e.voided && <p>{e.difference === 0 ? "Matches the record" : `${formatEggs(Math.abs(e.difference!))} ${e.difference! > 0 ? "more" : "fewer"} than the record`}</p>}
        {c && c.broken > 0 && <p>{c.broken} broken while collecting, not counted in the store</p>}
        {c?.place && <p>{c.place}</p>}
        {e.reason && <p>{e.reason}{e.gift?.value != null && `, worth ${kes(e.gift.value)}`}</p>}
        {e.gift && <p>{APPROVAL[e.gift.approval]}{e.gift.approvedBy && e.gift.approval !== "pending" && ` by ${e.gift.approvedBy}`}{e.gift.approvalNote && `: ${e.gift.approvalNote}`}</p>}
        {e.note && <p>“{e.note}”</p>}
        {e.overrideReason && <p>Below zero allowed: {e.overrideReason}</p>}
        <p className="fa-small">
          {time(e.happenedAt)}. {c?.collectedBy && c.collectedBy !== e.enteredBy && `Collected by ${c.collectedBy}. `}Entered by {e.enteredBy}{lateBy > 3_600_000 && !e.demo && ` on ${formatMoment(e.enteredAt)}`} {e.demo && <Demo />}
        </p>
        {e.voided ? <p className="fa-small"><b>Cancelled</b>{e.voided.by && ` by ${e.voided.by}`}: {e.voided.reason}</p> : canCancel && <CancelEntry url={`/eggs/${e.id}/void`} onDone={onChanged} />}
      </div>
    </li>
  );
}

/** Where a day's eggs came from and went. The lines always add up to the last one. */
function DaySum({ d }: { d: EggDay }) {
  const lines: [string, number, boolean][] = [
    ["Collected", d.collected, true], ["Broken in the store", -d.broken, false], ["Given free", -d.gifts, false], ["Home use", -d.homeUse, false],
    ["First count", d.openingStock, false], ["Count difference", d.difference, false],
  ];
  return (
    <dl className="fe-sum">
      <div><dt>Start of the day</dt><dd>{formatEggs(d.opening)}</dd></div>
      {lines.filter(([, n, always]) => always || n !== 0).map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{signed(n)}</dd></div>)}
      <div className="total"><dt>{d.day === farmDay() ? "In store" : "End of the day"}</dt><dd>{formatEggs(d.closing)}</dd></div>
    </dl>
  );
}

function DayRecord({ day, setDay, record, canCancel, onChanged }: { day: string; setDay: (d: string) => void; record: { data: EggDay | null; error: string; reload: () => void }; canCancel: boolean; onChanged: () => void }) {
  const today = farmDay();
  return (
    <section className="fa-card" aria-label="Egg record">
      <div className="fe-days">
        <button type="button" className="f-btn f-btn-icon" onClick={() => setDay(addDays(day, -1))} aria-label="The day before"><ChevronLeft aria-hidden="true" /></button>
        <label><h2>{dayName(day)}</h2><input type="date" aria-label="Choose a day" value={day} max={today} onChange={(e) => e.target.value && e.target.value <= today && setDay(e.target.value)} /></label>
        <button type="button" className="f-btn f-btn-icon" onClick={() => setDay(addDays(day, 1))} disabled={day >= today} aria-label="The day after"><ChevronRight aria-hidden="true" /></button>
      </div>
      <Loaded state={record}>
        {(d) => (
          <>
            <DaySum d={d} />
            {d.brokenAtCollection > 0 && <p className="fa-note">{d.brokenAtCollection} more {d.brokenAtCollection === 1 ? "egg" : "eggs"} broke while collecting and never entered the store.</p>}
            {d.entries.length === 0
              ? <Blank icon={PenLine} title="Nothing recorded on this day" />
              : <ol className="fe-entries">{d.entries.map((e) => <Entry key={e.id} e={e} canCancel={canCancel} onChanged={onChanged} />)}</ol>}
          </>
        )}
      </Loaded>
    </section>
  );
}

export default function Eggs() {
  const { user } = useStaff();
  const manages = user?.role !== "worker";
  const [day, setDay] = useState(farmDay);
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const flock = useLoad<Flock>(farmApi, "/flock");
  const record = useLoad<EggDay>(farmApi, `/eggs/days/${day}`);
  // While another day loads, don't show the old day's figures under the new day's name.
  const shown = record.data?.day === day ? record : { ...record, data: null };
  const changed = () => {
    void eggs.reload();
    void record.reload();
  };
  return (
    <div className="fa">
      <div className="fa-today">
        <div className="fa-col">
          <Loaded state={eggs}>
            {(e) => (
              <>
                <Loaded state={flock}>{(f) => <EggPanel eggs={e} flock={f} onSaved={changed} />}</Loaded>
                {manages && <GiftsWaiting gifts={e.giftsWaiting} onDone={changed} />}
              </>
            )}
          </Loaded>
        </div>
        <div className="fa-col"><DayRecord day={day} setDay={setDay} record={shown} canCancel={manages} onChanged={changed} /></div>
      </div>
    </div>
  );
}
