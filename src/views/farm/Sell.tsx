import { useState, type FormEvent } from "react";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Egg, PackageCheck, Trash2, UserPlus } from "lucide-react";
import { eggValue, EGGS_PER_TRAY, formatEggs, splitEggs, toEggs } from "@shared/eggs";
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

const QUICK = [{ label: "1 tray", eggs: 30 }, { label: "5 trays", eggs: 150 }, { label: "10 trays", eggs: 300 }, { label: "Half a tray", eggs: 15 }, { label: "1 egg", eggs: 1 }];
const NOT_LISTED = "new";

/** The till: what they take on the left, who and how they pay on the right. One sale; a new one starts with a fresh copy. */
function Terminal({ counter, onSold }: { counter: Counter & { price: NonNullable<Counter["price"]> }; onSold: (id: string) => void }) {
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
        <section className="fa-card" aria-label="What are they taking?">
          <header className="fa-card-head"><h2>What are they taking?</h2><span className={`pill ${free > 0 ? "pill-green" : "pill-red"}`}>{free > 0 ? `${formatEggs(free)} free to sell` : "Nothing free to sell"}</span></header>
          <div className="sl-quick">
            {QUICK.map((q) => (
              <button key={q.label} type="button" onClick={() => setEggs((n) => n + q.eggs)} aria-label={`Add ${q.label}`}>
                <span className="fa-icon collected"><Egg size={20} aria-hidden="true" /></span><b>{q.label}</b><small>{kes(eggValue(q.eggs, price))}</small>
              </button>
            ))}
          </div>
          <div className="sl-count">
            <NumberField label="Trays" value={trays || null} onChange={(n) => setEggs(toEggs(n ?? 0, loose))} error={errorFor("eggs")} />
            <NumberField label="Loose eggs" value={loose || null} onChange={(n) => setEggs(toEggs(trays, n ?? 0))} />
          </div>
          {counter.held > 0 && <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span><b>Don&apos;t sell the {formatEggs(counter.held)} that are held.</b> A medicine was still wearing off when they were laid.</span></p>}
          {(paidWaiting > 0 || reserved > 0) && <p className="fa-note">In the store: {formatEggs(stock)}. Paid for and waiting: {formatEggs(paidWaiting)}.{reserved > 0 && ` Reserved online: ${formatEggs(reserved)}.`}</p>}
        </section>
      </div>

      <section className="fa-card sl-pay" aria-label="Payment">
        <div className="sl-bill">
          {eggs === 0 ? <p>Add trays or eggs to start.</p> : (
            <ul>
              {trays > 0 && <li><span>{trays} × tray of {EGGS_PER_TRAY}</span><b>{kes(trays * price.perCrate)}</b></li>}
              {loose > 0 && <li><span>{loose} × egg</span><b>{kes(loose * price.perLooseEgg)}</b></li>}
              {(discount ?? 0) > 0 && <li><span>Discount</span><b>− {kes(discount!)}</b></li>}
            </ul>
          )}
          <p className="sl-total" aria-live="polite"><span>To pay</span><b>{kes(total)}</b></p>
          {eggs > 0 && <button type="button" className="sl-clear" onClick={() => setEggs(0)}><Trash2 size={16} aria-hidden="true" /> Clear</button>}
        </div>
        <div className="f-form">
          <div className="f-field">
            <label className="f-label" htmlFor="sl-buyer">Who is buying?</label>
            <select id="sl-buyer" className="f-input f-select" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in customer</option>
              <option value={NOT_LISTED}>Someone not on the list</option>
              <optgroup label="Customers">{customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone && `, ${c.phone}`} ({BUYER_TYPES[c.type]})</option>)}</optgroup>
            </select>
          </div>
          {customerId === NOT_LISTED && <><TextField required label="Their name" placeholder="e.g. Jane Wanjiku" value={name} onChange={setName} autoComplete="off" error={errorFor("customerName")} /><TextField label="Their phone (optional)" placeholder="0712 345 678" type="tel" value={phone} onChange={setPhone} autoComplete="off" error={errorFor("customerPhone")} /></>}
          <PayFields pay={pay} total={total} errorFor={errorFor} />
          <Choices required label="When do the eggs leave?" value={leaving} onChange={setLeaving} options={[{ value: "now", label: "Now" }, { value: "later", label: "Later", hint: "Kept for them" }]} />
          {cutting
            ? <><NumberField label="Discount" unit="KES" step={10} value={discount} onChange={setDiscount} error={errorFor("discount")} /><TextField required label="Why a discount?" value={discountReason} onChange={setDiscountReason} maxLength={100} error={errorFor("discountReason")} /></>
            : <button type="button" className="f-link" onClick={() => setCutting(true)}>Give a discount</button>}
          <NoteField value={note} onChange={setNote} error={errorFor("note")} />
          <WhenField when={when} error={errorFor("happenedAt")} />
          <FormError>{refused ?? otherError("eggs", "customerName", "customerPhone", "discount", "discountReason", "note", "happenedAt", "code", ...[0, 1].flatMap((i) => [`payments.${i}.code`, `payments.${i}.amount`]))}</FormError>
          {insists && <TextField required label="Sell them anyway? Say why" hint="Only the owner can. Count the store soon." value={override} onChange={setOverride} />}
          <Submit busy={busy}>{eggs ? `Take ${kes(total)}` : "Take payment"}</Submit>
        </div>
      </section>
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
            <p>{formatEggs(s.eggs)} to {s.customerName}. Invoice {invoiceNo(s.number)}.</p>
            {s.status !== "collected" && <p className="fa-notice"><PackageCheck size={20} aria-hidden="true" /> <span>The eggs stay in the store. Hand them over on the Orders page.</span></p>}
            <Link to={`/farm/sales/${id}`} className="f-btn">Open or share the invoice <ArrowUpRight size={16} aria-hidden="true" /></Link>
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
      <PageHeader title="Sell eggs" subtitle="Eggs leave only when they are paid in full." actions={<Link to="/farm/customers" className="f-btn"><UserPlus size={18} aria-hidden="true" /> Customers</Link>} />
      <Loaded state={counter}>
        {(c) => (
          <>
            {c.price
              ? <Terminal key={round} counter={{ ...c, price: c.price }} onSold={done} />
              : <section className="fa-card"><Blank icon={Egg} title="No egg price yet">The owner sets the price of a tray and of one egg in Settings.</Blank></section>}
            <Card title="Sold today" link={{ to: "/farm/sales", label: "All sales" }} flush={c.latest.length > 0}>
              {c.latest.length === 0 ? <p className="fa-note">Nothing sold yet today.</p> : (
                <ul className="fa-tx">
                  {c.latest.map((s) => (
                    <li key={s.id}><span className="fa-icon collected"><Egg size={18} aria-hidden="true" /></span>
                      <div><b><Link to={`/farm/sales/${s.id}`}>{s.customerName}</Link></b><span>{timeOf(s.paidAt!)}, {formatEggs(s.eggs)}, {paidWith(s)}</span> {s.status !== "collected" && <StatusPill status={s.status} />}</div>
                      <strong className={s.status === "voided" ? "" : "in"}>{kes(s.total)}</strong></li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}
      </Loaded>
      {sold && <Sold id={sold} onClose={() => setSold(null)} />}
    </div>
  );
}
