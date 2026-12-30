import { useState } from "react";
import { formatEggs } from "@shared/eggs";
import { addDays, dayStart, farmDay, formatMoment } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { PageHeader } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { Demo } from "./Badges";
import CancelEntry from "./CancelEntry";
import EggStore from "./EggStore";
import EggTable, { useEggTable } from "./EggTable";
import HeldEggs from "./HeldEggs";
import GiftsWaiting from "./GiftsWaiting";
import { amountOf, ENTRY_ICONS, signed, timeOf, titleOf } from "./egg-entries";
import type { EggDay, EggsNow } from "./eggs-types";
import { kes, type Flock } from "./flock-types";

const APPROVAL = { pending: "Waiting for approval", approved: "Approved", declined: "Not approved" };
function dayName(day: string) {
  const today = farmDay();
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return dayStart(day).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", weekday: "long", day: "numeric", month: "long" });
}

/** One line of a day, in the columns time, entry, trays, who and details. */
function Entry({ e, canCancel, onChanged }: { e: EggDay["entries"][number]; canCancel: boolean; onChanged: () => void }) {
  const owner = useStaff().user?.role === "owner";
  const Icon = ENTRY_ICONS[e.type];
  const c = e.collection;
  const lateBy = +new Date(e.enteredAt) - +new Date(e.happenedAt);
  return (
    <div role="row" className={e.voided ? "off" : ""}>
      <div role="cell" className="dl-time">{timeOf(e.happenedAt)}</div>
      <div role="cell" className="dl-what"><Icon size={18} aria-hidden="true" /> <b>{titleOf(e)}</b></div>
      <div role="cell" className="dl-eggs"><b>{amountOf(e)}</b></div>
      <div role="cell" className="dl-who">
        {c?.collectedBy && c.collectedBy !== e.enteredBy && <p>Collected by {c.collectedBy}</p>}
        <p>{c?.collectedBy && c.collectedBy !== e.enteredBy ? "Entered by " : ""}{e.enteredBy}{lateBy > 3_600_000 && !e.demo && ` on ${formatMoment(e.enteredAt)}`} {e.demo && <Demo />}</p>
      </div>
      <div role="cell" className="dl-more">
        {e.type === "count" && !e.isOpening && !e.voided && <p>{e.difference === 0 ? "Matches the record" : `${formatEggs(Math.abs(e.difference!))} ${e.difference! > 0 ? "more" : "fewer"} than the record`}</p>}
        {c && c.broken > 0 && <p>{c.broken} broken while collecting</p>}
        {e.type === "collected" && e.held !== null && <p>Not in the store: a medicine is wearing off</p>}
        {e.treatment && <p>{e.treatment}</p>}
        {c?.place && <p>{c.place}</p>}
        {e.reason && <p>{e.reason}{e.gift?.value != null && `, worth ${kes(e.gift.value)}`}</p>}
        {e.gift && <p>{APPROVAL[e.gift.approval]}{e.gift.approvedBy && e.gift.approval !== "pending" && ` by ${e.gift.approvedBy}`}{e.gift.approvalNote && `: ${e.gift.approvalNote}`}</p>}
        {e.note && <p>“{e.note}”</p>}
        {e.overrideReason && <p>Below zero allowed: {e.overrideReason}</p>}
        {e.voided ? <p><b>Cancelled</b>{e.voided.by && ` by ${e.voided.by}`}: {e.voided.reason}</p> : canCancel && !e.sale && (owner || e.type !== "held") && <CancelEntry url={`/eggs/${e.id}/void`} onDone={onChanged} />}
      </div>
    </div>
  );
}

/** The day as one sum in trays: start, in, out, end. The small lines say what each part is made of. */
function DaySum({ d }: { d: EggDay }) {
  const parts: { label: string; sign: string; lines: [string, number][] }[] = [
    { label: "Came in", sign: "+", lines: [["Collected", d.collected], ["Came back", d.returned], ["Held eggs put back", d.released]] },
    { label: "Went out", sign: "−", lines: [["Sold", d.sold], ["Given free", d.gifts], ["Home use", d.homeUse], ["Broken in the store", d.broken], ["Moved to held eggs", d.held]] },
  ];
  const counts = d.openingStock + d.difference;
  return (
    <dl className="ed-sum">
      <div><dt>Start of the day</dt><dd>{formatEggs(d.opening)}</dd></div>
      {parts.map(({ label, sign, lines }) => {
        const all = lines.reduce((n, [, eggs]) => n + eggs, 0);
        const some = lines.filter(([, eggs]) => eggs !== 0);
        return <div key={label}><dt>{label}</dt><dd>{all ? `${sign} ${formatEggs(all)}` : "Nothing"}</dd>{some.map(([name, eggs]) => <dd key={name} className="line"><span>{name}</span> {some.length > 1 && formatEggs(eggs)}</dd>)}</div>;
      })}
      {counts !== 0 && <div><dt>{d.openingStock ? "First count" : "Store count"}</dt><dd>{signed(counts)}</dd><dd className="line">{d.openingStock ? "The record starts here" : "Different from the record"}</dd></div>}
      <div className="total"><dt>{d.day === farmDay() ? "In store now" : "End of the day"}</dt><dd>{formatEggs(d.closing)}</dd></div>
    </dl>
  );
}

/** What opens under a day in the table: its sum, then every entry in rows and columns. */
function DayRecord({ day, record, canCancel, onChanged }: { day: string; record: { data: EggDay | null; error: string; reload: () => void }; canCancel: boolean; onChanged: () => void }) {
  return (
    <section className="ed" aria-label="Egg record">
      <h3>{dayName(day)}</h3>
      <Loaded state={record}>
        {(d) => (
          <>
            <DaySum d={d} />
            {(d.collectedHeld > 0 || d.thrownAway > 0) && <p className="fa-note">Because of a medicine, {formatEggs(d.collectedHeld)} went to the held eggs instead of the store{d.thrownAway > 0 && `, and ${formatEggs(d.thrownAway)} were thrown away`}.</p>}
            {d.entries.length === 0 ? <p className="fa-note">Nothing was recorded on this day.</p> : (
              <div role="table" aria-label="Entries" className="dl">
                <div role="row" className="dl-head"><span role="columnheader">Time</span><span role="columnheader">Entry</span><span role="columnheader" className="dl-eggs">Trays</span><span role="columnheader">Recorded by</span><span role="columnheader">Details</span></div>
                {d.entries.map((e) => <Entry key={e.id} e={e} canCancel={canCancel} onChanged={onChanged} />)}
              </div>
            )}
          </>
        )}
      </Loaded>
    </section>
  );
}

export default function Eggs() {
  const { user } = useStaff();
  const manages = user?.role !== "worker";
  const [day, setDay] = useState<string | null>(null);
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const flock = useLoad<Flock>(farmApi, "/flock");
  const record = useLoad<EggDay>(farmApi, day && `/eggs/days/${day}`);
  // While another day loads, don't show the old day's figures under the new day's name.
  const shown = record.data?.day === day ? record : { ...record, data: null };
  const table = useEggTable();
  const changed = () => {
    void table.reload();
    void eggs.reload();
    void record.reload();
  };
  return (
    <div className="fa ep">
      <PageHeader title="Eggs collection" subtitle="Every day's trays: collected, gone out and in store." />
      <Loaded state={eggs}>
        {(e) => (
          <>
            <Loaded state={flock}>{(f) => <EggStore eggs={e} flock={f} onSaved={changed} />}</Loaded>
            <div className="ep-asks">
              <HeldEggs held={e.held} holds={e.holds} onChanged={changed} />
              {manages && <GiftsWaiting gifts={e.giftsWaiting} onDone={changed} />}
            </div>
          </>
        )}
      </Loaded>
      <EggTable table={table} day={day} onOpen={(d) => setDay(d === day ? null : d)}>
        {day && <DayRecord day={day} record={shown} canCancel={manages} onChanged={changed} />}
      </EggTable>
    </div>
  );
}
