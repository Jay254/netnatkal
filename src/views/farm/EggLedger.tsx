import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { addDays, dayStart, farmDay, formatMoment } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { useStaff } from "@/context/session";
import { Demo } from "./Badges";
import CancelEntry from "./CancelEntry";
import { ENTRY_ICONS, timeOf, titleOf, type DayEntry } from "./egg-entries";
import { Trays } from "./EggTable";
import type { EggDay } from "./eggs-types";
import { kes } from "./flock-types";

const APPROVAL = { pending: "Waiting for approval", approved: "Approved", declined: "Not approved" };
function dayName(day: string) {
  const today = farmDay();
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return dayStart(day).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", weekday: "long", day: "numeric", month: "long" });
}

/** What an entry did to the store. A count moves it by what it differs from the record. */
const change = (e: DayEntry) => (e.type === "count" ? e.difference : e.eggs) ?? 0;

/** What there is to say about an entry, under its name. */
function details(e: DayEntry): ReactNode[] {
  const c = e.collection;
  const lines: ReactNode[] = [];
  if (e.type === "count" && !e.isOpening && !e.voided) lines.push(e.difference === 0 ? "Matches the record" : `${formatEggs(Math.abs(e.difference!))} ${e.difference! > 0 ? "more" : "fewer"} than the record`);
  if (c && c.broken > 0) lines.push(`${c.broken} broken while collecting`);
  if (e.type === "collected" && e.held !== null) lines.push(`${formatEggs(e.held)} held, not in the store: a medicine is wearing off`);
  if (e.type === "thrown_away") lines.push(`${formatEggs(Math.abs(e.held!))} thrown away`);
  if (e.treatment) lines.push(e.treatment);
  if (c?.place) lines.push(c.place);
  if (e.reason) lines.push(`${e.reason}${e.gift?.value != null ? `, worth ${kes(e.gift.value)}` : ""}`);
  if (e.gift) lines.push(`${APPROVAL[e.gift.approval]}${e.gift.approvedBy && e.gift.approval !== "pending" ? ` by ${e.gift.approvedBy}` : ""}${e.gift.approvalNote ? `: ${e.gift.approvalNote}` : ""}`);
  if (e.note) lines.push(`“${e.note}”`);
  if (e.overrideReason) lines.push(`Below zero allowed: ${e.overrideReason}`);
  if (e.voided) lines.push(<><b>Cancelled</b>{e.voided.by && ` by ${e.voided.by}`}: {e.voided.reason}</>);
  return lines;
}

function Row({ e, canCancel, onChanged }: { e: DayEntry; canCancel: boolean; onChanged: () => void }) {
  const owner = useStaff().user?.role === "owner";
  const Icon = ENTRY_ICONS[e.type];
  const by = e.collection?.collectedBy;
  const lateBy = +new Date(e.enteredAt) - +new Date(e.happenedAt);
  const n = change(e);
  return (
    <tr className={e.voided ? "off" : undefined}>
      <td className="wide">{timeOf(e.happenedAt)}</td>
      <td className="el-what">
        <p className="el-name"><Icon size={18} aria-hidden="true" /> <b>{titleOf(e)}</b></p>
        <p className="narrow">{timeOf(e.happenedAt)}, {by ?? e.enteredBy}</p>
        {details(e).map((line, i) => <p key={i}>{line}</p>)}
        {!e.voided && canCancel && !e.sale && (owner || e.type !== "held") && <CancelEntry url={`/eggs/${e.id}/void`} onDone={onChanged} />}
      </td>
      <td className="wide el-who">
        <p>{by ?? e.enteredBy} {e.demo && <Demo />}</p>
        {((by && by !== e.enteredBy) || (lateBy > 3_600_000 && !e.demo)) && <p>Entered{by && by !== e.enteredBy && ` by ${e.enteredBy}`}{lateBy > 3_600_000 && !e.demo && ` ${formatMoment(e.enteredAt)}`}</p>}
      </td>
      <td className="num wide"><Trays n={Math.max(0, n)} /></td>
      <td className="num wide"><Trays n={Math.max(0, -n)} /></td>
      <td className="num narrow"><Trays n={n} signed /></td>
      <td className="num strong">{e.balance === null ? <Trays n={0} /> : <Trays n={e.balance} zero />}</td>
    </tr>
  );
}

/** One day as a ledger: what it started with, every entry in order with what was left after it, and what it ended with. */
export default function EggLedger({ day, onDay, record, canCancel, onChanged }: {
  day: string; onDay: (day: string) => void; record: { data: EggDay | null; error: string; reload: () => void }; canCancel: boolean; onChanged: () => void;
}) {
  const today = farmDay();
  return (
    <section className="fa-card el" id="egg-day" aria-label="Egg record">
      <header className="et-head">
        <div><h2>{dayName(day)}</h2><p className="fa-card-sub">Every entry of the day, in trays, and what was left in the store after it.</p></div>
        <div className="et-tools">
          <button type="button" className="f-btn" onClick={() => onDay(addDays(day, -1))}><ChevronLeft size={18} aria-hidden="true" /> Day before</button>
          <button type="button" className="f-btn" disabled={day >= today} onClick={() => onDay(addDays(day, 1))}>Next day <ChevronRight size={18} aria-hidden="true" /></button>
        </div>
      </header>
      <div className="el-body">
        <Loaded state={record}>
          {(d) => {
            const moves = d.entries.filter((e) => !e.voided).map(change);
            const came = moves.reduce((n, m) => n + Math.max(0, m), 0);
            const left = moves.reduce((n, m) => n + Math.max(0, -m), 0);
            return (
              <>
                <div className="eg-table">
                  <table aria-label="Entries">
                    <colgroup><col className="c-time wide" /><col /><col className="c-who wide" /><col className="c-n wide" /><col className="c-n wide" /><col className="c-n narrow" /><col className="c-n" /></colgroup>
                    <thead><tr><th scope="col" className="wide">Time</th><th scope="col">Entry</th><th scope="col" className="wide">By</th><th scope="col" className="num wide">In</th><th scope="col" className="num wide">Out</th><th scope="col" className="num narrow">In or out</th><th scope="col" className="num">In store</th></tr></thead>
                    <tbody>
                      <tr className="el-start"><td className="wide" /><th scope="row">Start of the day</th><td className="wide" /><td className="wide" /><td className="wide" /><td className="narrow" /><td className="num strong"><Trays n={d.opening} zero /></td></tr>
                      {d.entries.length === 0 && <tr><td className="wide" /><td className="el-what"><p>Nothing was recorded on this day.</p></td><td className="wide" /><td className="wide" /><td className="wide" /><td className="narrow" /><td /></tr>}
                      {[...d.entries].reverse().map((e) => <Row key={e.id} e={e} canCancel={canCancel} onChanged={onChanged} />)}
                    </tbody>
                    <tfoot><tr className="total"><td className="wide" /><th scope="row">{day === today ? "In store now" : "End of the day"}</th><td className="wide" /><td className="num wide"><Trays n={came} /></td><td className="num wide"><Trays n={left} /></td><td className="num narrow"><Trays n={came - left} signed /></td><td className="num strong"><Trays n={d.closing} zero /></td></tr></tfoot>
                  </table>
                </div>
                {(d.collectedHeld > 0 || d.thrownAway > 0) && <p className="fa-note">Because of a medicine, {formatEggs(d.collectedHeld)} went to the held eggs instead of the store{d.thrownAway > 0 && `, and ${formatEggs(d.thrownAway)} were thrown away`}.</p>}
              </>
            );
          }}
        </Loaded>
      </div>
    </section>
  );
}
