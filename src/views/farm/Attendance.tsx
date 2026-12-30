import { useState, type FormEvent } from "react";
import { Clock, LogIn, LogOut, PencilLine, Users } from "lucide-react";
import { attendanceFixSchema, type Role } from "@shared/schemas";
import { farmDay, fromFarmInput, toFarmInput } from "@shared/time";
import { FormError, SelectField, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { Card, PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { Avatar } from "@/components/page/DataTable";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { timeOf } from "./egg-entries";
import { dayLabel, DayRange, useDays } from "./parts";

type Row = { staffId: string; name: string; day: string; inAt: string; outAt: string | null; changedBy: string | null; reason: string | null };
type Page = { today: string; mine: { inAt: string; outAt: string | null } | null; people: { id: string; name: string; role: Role }[]; rows: Row[] };
const worked = (r: { inAt: string; outAt: string | null }) => (r.outAt ? Math.round((+new Date(r.outAt) - +new Date(r.inAt)) / 60_000) : 0);
const hours = (minutes: number) => `${Math.floor(minutes / 60)} h ${minutes % 60} min`;

function FixForm({ people, row, onClose, onSaved }: { people: Page["people"]; row?: Row; onClose: () => void; onSaved: () => void }) {
  const [staffId, setStaffId] = useState(row?.staffId ?? "");
  const [day, setDay] = useState(row?.day ?? farmDay());
  const [start, setStart] = useState(row ? toFarmInput(new Date(row.inAt)).slice(11) : "08:00");
  const [end, setEnd] = useState(row?.outAt ? toFarmInput(new Date(row.outAt)).slice(11) : "");
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const at = (time: string) => { const d = fromFarmInput(`${day}T${time}`); return Number.isNaN(+d) ? "" : d.toISOString(); };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!staffId) return setMissing("Choose who");
    setMissing("");
    if (await submit(attendanceFixSchema, { inAt: at(start), outAt: end ? at(end) : null, reason }, (v) => farmApi.put(`/attendance/${staffId}/${day}`, v))) {
      toast.success("Saved");
      onSaved();
    }
  };
  return (
    <Sheet icon={PencilLine} title="Correct a day" about="For a day somebody forgot to start or end." onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        {row ? <p className="fa-strong">{row.name}, {dayLabel(row.day)}</p> : <>
          <SelectField required half label="Who?" value={staffId} onChange={setStaffId} error={missing}><option value="">Choose</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField>
          <TextField required half label="Which day?" type="date" value={day} max={farmDay()} onChange={setDay} />
        </>}
        <TextField required half label="Started" type="time" value={start} onChange={setStart} error={errorFor("inAt")} />
        <TextField half label="Ended (empty if still working)" type="time" value={end} onChange={setEnd} error={errorFor("outAt")} />
        <TextField required label="Why are you changing it?" placeholder="e.g. Forgot to sign out" value={reason} onChange={setReason} error={errorFor("reason")} />
        <FormError>{otherError("inAt", "outAt", "reason")}</FormError>
        <Submit busy={busy}>Save</Submit>
      </form>
    </Sheet>
  );
}

/** Everyone taps to start and end their own day: SmartPOS's attendance terminal without the fingerprint reader. */
export default function Attendance() {
  const { user } = useStaff();
  const manages = user?.role !== "worker";
  const range = useDays("7");
  const page = useLoad<Page>(farmApi, `/attendance?from=${range.days.from}&to=${range.days.to}`);
  const [busy, setBusy] = useState(false);
  const [fixing, setFixing] = useState<{ row?: Row } | null>(null);
  const tap = async (what: "start" | "end") => {
    setBusy(true);
    try {
      await farmApi.post(`/attendance/${what}`);
      toast.success(what === "start" ? "Have a good day" : "See you tomorrow");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    await page.reload();
    setBusy(false);
  };
  return (
    <div className="fa">
      <PageHeader title="Attendance" subtitle={manages ? "Who was at work, and when." : "Start your day, and end it before you leave."} actions={manages && <button type="button" className="f-btn" onClick={() => setFixing({})}><PencilLine size={18} aria-hidden="true" /> Correct a day</button>} />
      <Loaded state={page}>
        {(p) => {
          const minutes = p.rows.reduce((n, r) => n + worked(r), 0);
          const days = [...new Set(p.rows.map((r) => r.day))];
          return (
            <>
              <section className="fe at" aria-label="My day">
                <div><p className="fe-label">{dayLabel(p.today, { weekday: "long", day: "numeric", month: "long" })}</p><p className="fe-stock"><b>{!p.mine ? "Not started" : p.mine.outAt ? "Day finished" : "At work"}</b></p>
                  {p.mine && <p className="fe-counted">Started {timeOf(p.mine.inAt)}{p.mine.outAt && `, ended ${timeOf(p.mine.outAt)}`}</p>}</div>
                {!p.mine ? <button type="button" className="f-btn fe-main" disabled={busy} onClick={() => void tap("start")}><LogIn size={20} aria-hidden="true" /> Start work</button>
                  : !p.mine.outAt && <button type="button" className="f-btn fe-main" disabled={busy} onClick={() => void tap("end")}><LogOut size={20} aria-hidden="true" /> End work</button>}
              </section>
              <DayRange state={range} />
              {manages && <StatTiles cols={3}>
                <StatTile label="At work now" icon={Users} tone="green" value={p.rows.filter((r) => r.day === p.today && !r.outAt).length} hint={`of ${p.people.length}`} />
                <StatTile label="Hours worked" icon={Clock} tone="teal" value={hours(minutes)} hint="Finished days only" />
                <StatTile label="Never ended" icon={PencilLine} tone="gold" value={p.rows.filter((r) => r.day !== p.today && !r.outAt).length} hint="Correct these days" />
              </StatTiles>}
              {days.length === 0 ? <section className="fa-card"><Blank icon={Clock} title="Nobody recorded in these days" /></section> : days.map((day) => (
                <Card key={day} title={dayLabel(day, { weekday: "long", day: "numeric", month: "long" })}>
                  <ul className="fa-rows">
                    {p.rows.filter((r) => r.day === day).map((r) => (
                      <li key={r.staffId}>
                        <span className="dt-person"><Avatar name={r.name} size="sm" /><span>{r.name}<small>{timeOf(r.inAt)} to {r.outAt ? timeOf(r.outAt) : day === p.today ? "now" : "not ended"}</small>{r.changedBy && <small>Corrected by {r.changedBy}: {r.reason}</small>}</span></span>
                        <span className="at-end">{r.outAt && <b>{hours(worked(r))}</b>}{manages && <button type="button" className="f-link" onClick={() => setFixing({ row: r })} aria-label={`Correct ${r.name}`}>Correct</button>}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </>
          );
        }}
      </Loaded>
      {fixing && page.data && <FixForm people={page.data.people} row={fixing.row} onClose={() => setFixing(null)} onSaved={() => { setFixing(null); void page.reload(); }} />}
    </div>
  );
}
