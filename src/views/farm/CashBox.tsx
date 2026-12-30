import { useState, type FormEvent } from "react";
import { Banknote, Coins } from "lucide-react";
import { cashCloseSchema } from "@shared/schemas";
import { formatMoment } from "@shared/time";
import { FormError, NumberField, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { kes } from "./flock-types";

type Box = { opening: number; cashIn: number; refunds: number; spent: number; expected: number };
type Close = Box & { id: string; closedAt: string; by: string | null; counted: number; difference: number; takenOut: number; note: string | null; /** Nothing to compare it with. */ first?: boolean };
type Page = { box: Box; lastAt: string | null; closes: Close[] };
const signed = (n: number) => (n < 0 ? `− ${kes(-n)}` : kes(n));
const over = (n: number) => (n === 0 ? "Exactly right" : `${kes(Math.abs(n))} ${n > 0 ? "more" : "less"} than expected`);

function BoxSum({ box }: { box: Box }) {
  return (
    <dl className="fe-sum">
      <div><dt>Left in the box last time</dt><dd>{kes(box.opening)}</dd></div>
      <div><dt>Cash from sales</dt><dd>+ {kes(box.cashIn)}</dd></div>
      {box.refunds > 0 && <div><dt>Cash given back</dt><dd>− {kes(box.refunds)}</dd></div>}
      {box.spent !== 0 && <div><dt>{box.spent > 0 ? "Paid out for expenses" : "Expenses cancelled"}</dt><dd>{box.spent > 0 ? "− " : "+ "}{kes(Math.abs(box.spent))}</dd></div>}
      <div className="total"><dt>Should be in the box</dt><dd>{signed(box.expected)}</dd></div>
    </dl>
  );
}

function CountForm({ page, onSaved }: { page: Page; onSaved: () => void }) {
  const [id] = useState(uuid);
  const [counted, setCounted] = useState<number | null>(null);
  const [takenOut, setTakenOut] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const difference = counted === null ? null : counted - page.box.expected;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(cashCloseSchema, { id, counted: counted as number, takenOut: takenOut ?? 0, note }, (v) => farmApi.post("/closes", v))) {
      toast.success("Day closed", `${kes((counted ?? 0) - (takenOut ?? 0))} stays in the box`);
      onSaved();
    }
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <BoxSum box={page.box} />
      <NumberField required label="Cash you counted" unit="KES" step={50} value={counted} onChange={setCounted} error={errorFor("counted")} hint={difference === null ? "Count every note and coin in the box." : page.lastAt ? over(difference) : "The first count is where the cash record starts."} />
      <NumberField label="How much are you taking out?" unit="KES" step={500} value={takenOut} onChange={setTakenOut} error={errorFor("takenOut")} hint={counted === null ? "To the bank or the owner. The rest stays for change." : `${kes(Math.max(0, counted - (takenOut ?? 0)))} stays in the box.`} />
      <TextField label={difference && page.lastAt ? "What do you think happened?" : "Note (optional)"} value={note} onChange={setNote} maxLength={300} error={errorFor("note")} />
      <FormError>{otherError("counted", "takenOut", "note")}</FormError>
      <p className="fa-note">Count the eggs in the store too, on the <Link to="/farm/eggs" className="f-link">Eggs collection</Link> page.</p>
      <Submit busy={busy}>Close the day</Submit>
    </form>
  );
}

const SHOWN = 5;
function Counts({ closes }: { closes: Close[] }) {
  const [all, setAll] = useState(false);
  if (!closes.length) return <p className="fa-note">None yet. The first count is where the cash record starts.</p>;
  return (
    <>
      <div className="db-tbl">
        <table>
          <thead><tr><th>Counted</th><th className="n wide">Should be</th><th className="n">In the box</th><th className="n">Difference</th><th className="n wide">Taken out</th></tr></thead>
          <tbody>
            {(all ? closes : closes.slice(0, SHOWN)).map((c) => (
              <tr key={c.id}>
                <td>{formatMoment(c.closedAt)}<small className="fa-sub">{c.by}</small>{c.takenOut > 0 && <span className="small">{kes(c.takenOut)} taken out</span>}{c.note && <small className="fa-sub">“{c.note}”</small>}</td>
                <td className="n wide">{signed(c.expected)}</td>
                <td className="n">{kes(c.counted)}</td>
                <td className="n">{c.first ? "First count" : c.difference === 0 ? "None" : `${kes(Math.abs(c.difference))} ${c.difference > 0 ? "more" : "less"}`}</td>
                <td className="n wide">{kes(c.takenOut)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {closes.length > SHOWN && <button type="button" className="f-link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${closes.length} counts`}</button>}
    </>
  );
}

/** The cash box, on top of the sales page: what should be in it, and counting it to close the day. */
export default function CashBox() {
  const page = useLoad<Page>(farmApi, "/closes", { fresh: true });
  const [counting, setCounting] = useState(false);
  return (
    <>
      <Loaded state={page}>
        {(p) => (
          <section className="fa-card cb" aria-label="Cash box">
            <div className="cb-now">
              <span className="fa-icon"><Banknote size={24} aria-hidden="true" /></span>
              <div><h2>Cash box</h2><p className="fa-card-sub">{p.lastAt ? `Last counted ${formatMoment(p.lastAt)}` : "Never counted before"}</p></div>
              <p className="cb-sum"><b>{signed(p.box.expected)}</b><span>should be in it now</span></p>
              <button type="button" className="f-btn" onClick={() => setCounting(true)}><Coins size={18} aria-hidden="true" /> Count and close the day</button>
            </div>
            <details className="fa-more">
              <summary>How it adds up, and earlier counts</summary>
              <div className="cb-more"><div><h3>Since the last count</h3><BoxSum box={p.box} /></div><div><h3>Earlier counts</h3><Counts closes={p.closes.map((c, i) => ({ ...c, first: i === p.closes.length - 1 && p.closes.length < 60 }))} /></div></div>
            </details>
          </section>
        )}
      </Loaded>
      {counting && page.data && (
        <Sheet icon={Coins} title="Close the day" about="Count the cash box, and compare it with what the records say." onClose={() => setCounting(false)}>
          <CountForm page={page.data} onSaved={() => { setCounting(false); void page.reload(); }} />
        </Sheet>
      )}
    </>
  );
}
