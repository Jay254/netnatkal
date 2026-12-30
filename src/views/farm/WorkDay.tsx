import { useState } from "react";
import { Clock, LogIn, LogOut } from "lucide-react";
import type { Role } from "@shared/schemas";
import { Task } from "@/components/page/Page";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { timeOf } from "./egg-entries";
import { dayLabel } from "./parts";

export type WorkRow = { staffId: string; name: string; day: string; inAt: string; outAt: string | null; changedBy: string | null; reason: string | null };
/** `people` is empty for workers, who only see their own days. */
export type WorkDays = { today: string; mine: { inAt: string; outAt: string | null } | null; people: { id: string; name: string; role: Role }[]; rows: WorkRow[] };

/** The two taps everyone has: one to start their day, one to end it. */
function useTap(onChanged: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const tap = async (what: "start" | "end") => {
    setBusy(true);
    try {
      await farmApi.post(`/attendance/${what}`);
      toast.success(what === "start" ? "Have a good day" : "See you tomorrow");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    await onChanged();
    setBusy(false);
  };
  return { busy, tap };
}
const stateOf = (mine: WorkDays["mine"]) => (!mine ? "Not started" : mine.outAt ? "Day finished" : "At work");
const timesOf = (mine: NonNullable<WorkDays["mine"]>) => `Started ${timeOf(mine.inAt)}${mine.outAt ? `, ended ${timeOf(mine.outAt)}` : ""}`;
type Props = { days: WorkDays; onChanged: () => Promise<void> };

function TapButton({ days: { mine }, onChanged, className }: Props & { className: string }) {
  const { busy, tap } = useTap(onChanged);
  if (mine?.outAt) return null;
  return mine
    ? <button type="button" className={className} disabled={busy} onClick={() => void tap("end")}><LogOut size={19} aria-hidden="true" /> End work</button>
    : <button type="button" className={className} disabled={busy} onClick={() => void tap("start")}><LogIn size={19} aria-hidden="true" /> Start work</button>;
}

/** On the Attendance page. */
export default function WorkDay({ days, onChanged }: Props) {
  return (
    <section className="fe at" aria-label="My day">
      <div>
        <p className="fe-label">{dayLabel(days.today, { weekday: "long", day: "numeric", month: "long" })}</p>
        <p className="fe-stock"><b>{stateOf(days.mine)}</b></p>
        {days.mine && <p className="fe-counted">{timesOf(days.mine)}</p>}
      </div>
      <TapButton days={days} onChanged={onChanged} className="f-btn fe-main" />
    </section>
  );
}

/** On the dashboard. */
export function MyDay({ days, onChanged }: Props) {
  const { mine } = days;
  return (
    <section className="fa-card tasks" aria-label="My day">
      <Task icon={Clock} tone={!mine ? "navy" : "green"} title={`My day: ${stateOf(mine).toLowerCase()}`} text={mine ? timesOf(mine) : "Tap when you start work, and again when you leave."}>
        {!mine?.outAt && <TapButton days={days} onChanged={onChanged} className="f-btn" />}
      </Task>
    </section>
  );
}
