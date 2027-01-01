import { useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Egg, PackageCheck, Plus, Trash2 } from "lucide-react";
import { eggValue, formatEggs, splitEggs, toEggs } from "@shared/eggs";
import { saleSchema } from "@shared/schemas";
import { invoiceNo } from "@shared/sales";
import type { z } from "zod";
import { Choices, FormError, NumberField, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { NoteField, useWhen, WhenField } from "@/components/form/When";
import { Card, PageHeader } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { timeOf } from "./egg-entries";
import { kes } from "./flock-types";
import { PayFields, StatusPill, usePayment } from "./parts";
import { BUYER_TYPES, paidWith, type Counter } from "./sales-types";

const QUICK = [{ label: "1 tray", eggs: 30 }, { label: "5 trays", eggs: 150 }, { label: "10 trays", eggs: 300 }];
const NOT_LISTED = "new";

/** The till: what they take on the left, with `after` under it on a wide screen; the bill and the payment on the right. One sale; a new one starts with a fresh copy. */
function Terminal({ counter, onSold, after }: { counter: Counter & { price: NonNullable<Counter["price"]> }; onSold: (id: string) => void; after: ReactNode }) {
  const { user } = useStaff();
  const { price, free, stock, paidWaiting, reserved, customers } = counter;
  const [id] = useState(uuid);
  const [eggs, setEggs] = useState(0);
  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [discount, setDiscount] = useState<number | null>(null);
  const [discountReason, setDiscountReason] = useState("");
  const [cutting, setCutting] = useState(false);
  const [leaving, setLeaving] = useState<"now" | "later">("now");
  const [note, setNote] = useState<string | null>(null);
  const [override, setOverride] = useState("");
  const when = useWhen();
  const pay = usePayment();
  const { busy, submit, errorFor, otherError } = useSubmit();

  const { trays, loose } = splitEggs(eggs);
  const value = eggValue(eggs, price);
  const total = Math.max(0, value - (discount ?? 0));
  const refused = errorFor("override");
  const insists = user?.role === "owner" && Boolean(refused || override);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const sale: z.input<typeof saleSchema> = {
      id, eggs, happenedAt: when.moment(), customerId: customerId === NOT_LISTED ? null : customerId, ...(customerId === NOT_LISTED && { customerName: name, customerPhone: phone }),
      discount: discount ?? 0, discountReason, payments: pay.payments(total), handOver: leaving === "now", note, override: override || null,
    };
    if (await submit(saleSchema, sale, (v) => farmApi.post("/sales", v))) onSold(id);
  };

  return (
    <form className="sl" onSubmit={save} noValidate>
      <div className="fa-col">
        <section className="fa-card" aria-label="Eggs">
          <header className="fa-card-head"><h2>Eggs</h2><span className={`pill ${free > 0 ? "pill-green" : "pill-red"}`}>Free to sell: {free > 0 ? formatEggs(free) : "none"}</span></header>
          <div className="sl-quick">
            {QUICK.map((q) => (
              <button key={q.label} type="button" className="f-btn" onClick={() => setEggs((n) => n + q.eggs)} aria-label={`Add ${q.label}`}><Plus size={17} aria-hidden="true" /> {q.label}</button>
            ))}
          </div>
          <div className="sl-count">
            <NumberField label="Full trays" value={trays || null} onChange={(n) => setEggs(toEggs(n ?? 0, loose))} error={errorFor("eggs")} />
            <NumberField label="Eggs in a part tray" value={loose || null} onChange={(n) => setEggs(toEggs(trays, n ?? 0))} />
          </div>
          {counter.held > 0 && <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span><b>Held (medicine withdrawal): {formatEggs(counter.held)}</b> · Do not sell</span></p>}
          {(paidWaiting > 0 || reserved > 0) && <p className="fa-note">In store: {formatEggs(stock)} · Paid, waiting: {formatEggs(paidWaiting)}{reserved > 0 && ` · Reserved online: ${formatEggs(reserved)}`}</p>}
        </section>
      </div>

      <section className="fa-card sl-pay" aria-label="Payment">
        <div className="sl-bill">
          {eggs > 0 && (
            <ul>
              {trays > 0 && <li><span>{trays} {trays === 1 ? "tray" : "trays"} × {kes(price.perCrate)}</span><b>{kes(trays * price.perCrate)}</b></li>}
              {loose > 0 && <li><span>{loose} {loose === 1 ? "egg" : "eggs"} × {kes(price.perLooseEgg)}</span><b>{kes(loose * price.perLooseEgg)}</b></li>}
              {(discount ?? 0) > 0 && <li><span>Discount</span><b>− {kes(discount!)}</b></li>}
            </ul>
          )}
          <p className="sl-total" aria-live="polite"><span>Total</span><b>{kes(total)}</b></p>
          {eggs > 0 && <button type="button" className="sl-clear" onClick={() => setEggs(0)}><Trash2 size={16} aria-hidden="true" /> Clear</button>}
        </div>
        <div className="f-form">
          <div className="f-field">
            <label className="f-label" htmlFor="sl-buyer">Customer</label>
            <select id="sl-buyer" className="f-input f-select" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in</option>
              <option value={NOT_LISTED}>New customer</option>
              <optgroup label="Customers">{customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone && `, ${c.phone}`} ({BUYER_TYPES[c.type]})</option>)}</optgroup>
            </select>
          </div>
          {customerId === NOT_LISTED && <><TextField required label="Name" placeholder="e.g. Jane Wanjiku" value={name} onChange={setName} autoComplete="off" error={errorFor("customerName")} /><TextField label="Phone (optional)" placeholder="0712 345 678" type="tel" value={phone} onChange={setPhone} autoComplete="off" error={errorFor("customerPhone")} /></>}
          <PayFields pay={pay} total={total} errorFor={errorFor} />
          <Choices required label="Hand-over" value={leaving} onChange={setLeaving} options={[{ value: "now", label: "Now" }, { value: "later", label: "Later", hint: "kept in store" }]} />
          {cutting
            ? <><NumberField label="Discount" unit="KES" step={10} value={discount} onChange={setDiscount} error={errorFor("discount")} /><TextField required={(discount ?? 0) > 0} label="Discount reason" value={discountReason} onChange={setDiscountReason} maxLength={100} error={errorFor("discountReason")} /></>
            : <button type="button" className="f-link" onClick={() => setCutting(true)}>Add discount</button>}
          <NoteField value={note} onChange={setNote} error={errorFor("note")} />
          <WhenField when={when} error={errorFor("happenedAt")} />
          <FormError>{refused ?? otherError("eggs", "customerName", "customerPhone", "discount", "discountReason", "note", "happenedAt", "code", ...[0, 1].flatMap((i) => [`payments.${i}.code`, `payments.${i}.amount`]))}</FormError>
          {insists && <TextField required label="Override reason" hint="Owner only · Count store soon" value={override} onChange={setOverride} />}
          <Submit busy={busy}>{eggs ? `Save sale · ${kes(total)}` : "Save sale"}</Submit>
        </div>
      </section>
      <div className="sl-after">{after}</div>
    </form>
  );
}

function Sold({ id, onClose }: { id: string; onClose: () => void }) {
  const sale = useLoad<{ sale: { number: number | null; total: number; eggs: number; customerName: string; status: string } }>(farmApi, `/sales/${id}`);
  return (
    <Sheet icon={CheckCircle2} title="Sold" onClose={onClose}>
      <Loaded state={sale}>
        {({ sale: s }) => (
          <div className="f-form sl-sold">
            <p className="fa-big">{kes(s.total)}</p>
            <p>Eggs: {formatEggs(s.eggs)} · Customer: {s.customerName} · Invoice: {invoiceNo(s.number)}</p>
            {s.status !== "collected" && <p className="fa-notice"><PackageCheck size={20} aria-hidden="true" /> <span>Hand-over: later · via Orders</span></p>}
            <Link to={`/farm/sales/${id}`} className="f-btn">Invoice <ArrowUpRight size={16} aria-hidden="true" /></Link>
            <button type="button" className="f-btn f-btn-main" onClick={onClose}>Next customer</button>
          </div>
        )}
      </Loaded>
    </Sheet>
  );
}

/** Selling at the farm: SmartPOS's terminal, for eggs. */
export default function Sell() {
  const counter = useLoad<Counter>(farmApi, "/sales/counter", { fresh: true });
  const [round, setRound] = useState(0);
  const [sold, setSold] = useState<string | null>(null);
  const done = (id: string) => {
    setSold(id);
    setRound((n) => n + 1);
    void counter.reload();
  };
  return (
    <div className="fa">
      <PageHeader title="Sell eggs" subtitle="Full payment before hand-over" />
      <Loaded state={counter}>
        {(c) => (
          <>
            {c.price
              ? <Terminal key={round} counter={{ ...c, price: c.price }} onSold={done} after={<SoldToday c={c} />} />
              : <><section className="fa-card"><Blank icon={Egg} title="Egg price: not set">Set it in Settings</Blank></section><SoldToday c={c} /></>}
          </>
        )}
      </Loaded>
      {sold && <Sold id={sold} onClose={() => setSold(null)} />}
    </div>
  );
}

function SoldToday({ c }: { c: Counter }) {
  return (
    <Card title="Sold today" link={{ to: "/farm/sales", label: "All sales" }} flush={c.latest.length > 0}>
      {c.latest.length === 0 ? <p className="fa-note">No sales today</p> : (
        <ul className="fa-tx">
          {c.latest.map((s) => (
            <li key={s.id}><span className="fa-icon collected"><Egg size={18} aria-hidden="true" /></span>
              <div><b><Link to={`/farm/sales/${s.id}`}>{s.customerName}</Link></b><span>{timeOf(s.paidAt!)} · {formatEggs(s.eggs)} · {paidWith(s)}</span> {s.status !== "collected" && <StatusPill status={s.status} />}</div>
              <strong className={s.status === "voided" ? "" : "in"}>{kes(s.total)}</strong></li>
          ))}
        </ul>
      )}
    </Card>
  );
}
