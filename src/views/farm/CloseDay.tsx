import { useState, type FormEvent } from "react";
import { History } from "lucide-react";
import { cashCloseSchema } from "@shared/schemas";
import { formatMoment } from "@shared/time";
import { FormError, NumberField, Submit, TextField } from "@/components/form/Fields";
import { Loaded } from "@/components/form/States";
import { Card, PageHeader } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { kes } from "./flock-types";

type Box = { opening: number; cashIn: number; refunds: number; spent: number; expected: number };
type Close = Box & { id: string; closedAt: string; by: string | null; counted: number; difference: number; takenOut: number; note: string | null };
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
      <NumberField required label="Cash you counted" unit="KES" step={50} value={counted} onChange={setCounted} error={errorFor("counted")} hint={difference === null ? "Count every note and coin in the box." : page.lastAt ? over(difference) : "The first count is where the cash record starts."} />
      <NumberField label="How much are you taking out?" unit="KES" step={500} value={takenOut} onChange={setTakenOut} error={errorFor("takenOut")} hint={counted === null ? "To the bank or the owner. The rest stays for change." : `${kes(Math.max(0, counted - (takenOut ?? 0)))} stays in the box.`} />
      <TextField label={difference && page.lastAt ? "What do you think happened?" : "Note (optional)"} value={note} onChange={setNote} maxLength={300} error={errorFor("note")} />
      <FormError>{otherError("counted", "takenOut", "note")}</FormError>
      <Submit busy={busy}>Close the day</Submit>
    </form>
  );
}

/** Counting the cash box: what should be there against what is. */
export default function CloseDay() {
  const page = useLoad<Page>(farmApi, "/closes");
  return (
    <div className="fa">
      <PageHeader title="Close the day" subtitle="Count the cash box, and compare it with what the records say." />
      <Loaded state={page}>
        {(p) => (
          <div className="fa-lead-grid">
            <Card title="Cash box now" sub={p.lastAt ? `Since the last count, ${formatMoment(p.lastAt)}` : "Never counted before"}>
              <BoxSum box={p.box} />
              <CountForm key={p.lastAt ?? "first"} page={p} onSaved={() => void page.reload()} />
              <p className="fa-note">Count the eggs too, on the <Link to="/farm/eggs" className="f-link">Eggs collection</Link> page.</p>
            </Card>
            <Card title="Earlier counts">
              {p.closes.length === 0 ? <p className="fa-note"><History size={16} aria-hidden="true" className="inline" /> None yet.</p> : (
                <ul className="fa-rows">
                  {p.closes.map((c, i) => <li key={c.id}><span>{formatMoment(c.closedAt)}<small>{c.by}. {i === p.closes.length - 1 && p.closes.length < 60 ? "The record starts here" : over(c.difference)}{c.takenOut > 0 && `. ${kes(c.takenOut)} taken out`}</small>{c.note && <small>“{c.note}”</small>}</span><b>{kes(c.counted)}</b></li>)}
                </ul>
              )}
            </Card>
          </div>
        )}
      </Loaded>
    </div>
  );
}
