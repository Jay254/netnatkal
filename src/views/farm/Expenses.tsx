import { useState, type FormEvent } from "react";
import { Banknote, Landmark, Plus, Receipt, Smartphone } from "lucide-react";
import { EXPENSE_KINDS, expenseSchema, PAID_FROM, type PaidFrom } from "@shared/schemas";
import { formatDay } from "@shared/time";
import type { z } from "zod";
import { Choices, FormError, NumberField, SelectField, Submit, TextField } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { useWhen, WhenField } from "@/components/form/When";
import { Card, PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { Demo } from "./Badges";
import CancelEntry from "./CancelEntry";
import { kes } from "./flock-types";
import { DayRange, useDays } from "./parts";
import { PAID_FROM_LABELS } from "./sales-types";

type Expense = { id: string; amount: number; category: string; what: string; paidFrom: PaidFrom; supplier: string | null; demo: boolean; happenedAt: string; enteredBy: string; voided: { by: string | null; reason: string | null } | null };
type List = { expenses: Expense[]; suppliers: { id: string; name: string }[] };

function ExpenseForm({ suppliers, onClose, onSaved }: { suppliers: List["suppliers"]; onClose: () => void; onSaved: () => void }) {
  const [id] = useState(uuid);
  const [amount, setAmount] = useState<number | null>(null);
  const [category, setCategory] = useState("");
  const [what, setWhat] = useState("");
  const [paidFrom, setPaidFrom] = useState<PaidFrom | null>(null);
  const [supplierId, setSupplierId] = useState("");
  const when = useWhen();
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const expense = { id, amount, category, what, paidFrom, supplierId, happenedAt: when.moment() } as z.input<typeof expenseSchema>;
    if (await submit(expenseSchema, expense, (v) => farmApi.post("/expenses", v))) {
      toast.success("Expense saved", kes(amount ?? 0));
      onSaved();
    }
  };
  return (
    <Sheet icon={Receipt} title="Record an expense" onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={Receipt} title="The expense" done={Boolean(amount && category && what.trim())}>
          <NumberField required half label="How much?" unit="KES" step={100} value={amount} onChange={setAmount} error={errorFor("amount")} />
          <SelectField required half label="What kind?" value={category} onChange={setCategory} error={errorFor("category")}><option value="">Choose</option>{EXPENSE_KINDS.map((k) => <option key={k}>{k}</option>)}</SelectField>
          <TextField required label="What was it for?" placeholder="e.g. Two bags of layers mash" value={what} onChange={setWhat} maxLength={120} error={errorFor("what")} />
        </Section>
        <Section icon={Banknote} title="Payment" done={Boolean(paidFrom)}>
          <Choices required label="Paid from" value={paidFrom} onChange={setPaidFrom} options={PAID_FROM.map((p) => ({ value: p, label: PAID_FROM_LABELS[p] }))} error={errorFor("paidFrom")} />
          {suppliers.length > 0 && <SelectField label="Supplier (optional)" value={supplierId} onChange={setSupplierId}><option value="">None</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</SelectField>}
          <WhenField when={when} error={errorFor("happenedAt")} />
        </Section>
        <FormError>{otherError("amount", "category", "what", "paidFrom", "happenedAt")}</FormError>
        <Submit busy={busy} about={what}>Save expense</Submit>
      </form>
    </Sheet>
  );
}

export default function Expenses() {
  const range = useDays("30");
  const list = useLoad<List>(farmApi, `/expenses?from=${range.days.from}&to=${range.days.to}`);
  const [adding, setAdding] = useState(false);
  return (
    <div className="fa">
      <PageHeader title="Expenses" subtitle="Money the farm spent. Bills for orders come here by themselves when you pay them." actions={<button type="button" className="f-btn f-btn-main" onClick={() => setAdding(true)}><Plus size={19} aria-hidden="true" /> Record an expense</button>} />
      <DayRange state={range} />
      <Loaded state={list}>
        {({ expenses }) => {
          const standing = expenses.filter((e) => !e.voided);
          const from = (p: PaidFrom) => kes(standing.reduce((n, e) => n + (e.paidFrom === p ? e.amount : 0), 0));
          const all = standing.reduce((n, e) => n + e.amount, 0);
          const kinds = EXPENSE_KINDS.map((k) => ({ k, n: standing.reduce((n, e) => n + (e.category === k ? e.amount : 0), 0) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
          return (
            <>
              <StatTiles cols={4}>
                <StatTile label="Spent" icon={Receipt} tone="gold" value={kes(all)} hint={`${standing.length} ${standing.length === 1 ? "expense" : "expenses"}`} />
                <StatTile label="Cash box" icon={Banknote} tone="teal" value={from("cash")} /><StatTile label="M-Pesa" icon={Smartphone} tone="green" value={from("mpesa")} /><StatTile label="Bank" icon={Landmark} tone="navy" value={from("bank")} />
              </StatTiles>
              <div className="fa-lead-grid">
                <Card title="Every expense">
                  {expenses.length === 0 ? <Blank icon={Receipt} title="Nothing spent in these days" /> : (
                    <ol className="fe-entries">
                      {expenses.map((e) => (
                        <li key={e.id} className={e.voided ? "off" : ""}>
                          <span className="fa-icon"><Receipt size={20} aria-hidden="true" /></span>
                          <div>
                            <p className="fe-title"><b>{e.what}</b><b>{kes(e.amount)}</b></p>
                            <p className="fa-small">{e.category}, {PAID_FROM_LABELS[e.paidFrom]}{e.supplier && `, ${e.supplier}`}</p>
                            <p className="fa-small">{formatDay(e.happenedAt)}, {e.enteredBy} {e.demo && <Demo />}</p>
                            {e.voided ? <p className="fa-small"><b>Cancelled</b>{e.voided.by && ` by ${e.voided.by}`}: {e.voided.reason}</p> : <CancelEntry url={`/expenses/${e.id}/void`} onDone={() => void list.reload()} />}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </Card>
                {kinds.length > 0 && <Card title="Where it went"><ShareList rows={kinds.map((x) => ({ label: x.k, value: x.n }))} total={all} format={kes} /></Card>}
              </div>
            </>
          );
        }}
      </Loaded>
      {adding && list.data && <ExpenseForm suppliers={list.data.suppliers} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void list.reload(); }} />}
    </div>
  );
}

/** Parts of a whole, longest first, each with its amount. */
export function ShareList({ rows, total, format }: { rows: { label: string; value: number; hint?: string }[]; total: number; format: (n: number) => string }) {
  return <ul className="sh-list">{rows.map((r) => <li key={r.label}><span>{r.label}{r.hint && <small>{r.hint}</small>}</span><b>{format(r.value)}</b><i aria-hidden="true"><em style={{ width: `${total ? (r.value / total) * 100 : 0}%` }} /></i></li>)}</ul>;
}
