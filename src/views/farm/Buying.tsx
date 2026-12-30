import { useState, type FormEvent } from "react";
import { HandCoins, PackageCheck, PackageSearch, Plus, Receipt, Trash2, Truck } from "lucide-react";
import { PAID_FROM, payBillSchema, purchaseSchema, reasonSchema, receiveSchema, type PaidFrom } from "@shared/schemas";
import { orderNo } from "@shared/sales";
import { formatDay } from "@shared/time";
import { Choices, FormError, NumberField, SelectField, Submit, TextField } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { useWhen, WhenField } from "@/components/form/When";
import { PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { Demo } from "./Badges";
import { kes } from "./flock-types";
import { PAID_FROM_LABELS } from "./sales-types";
import { amount, type Item, type Purchase, type StoresNow, type Supplier } from "./stores-types";

type Line = { key: number; itemId: string; quantity: number | null; cost: number | null };

function OrderForm({ suppliers, items, onClose, onSaved }: { suppliers: Supplier[]; items: Item[]; onClose: () => void; onSaved: () => void }) {
  const [id] = useState(uuid);
  const [supplierId, setSupplierId] = useState("");
  const [lines, setLines] = useState<Line[]>([{ key: 0, itemId: "", quantity: null, cost: null }]);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const change = (key: number, part: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...part } : l)));
  const total = lines.reduce((n, l) => n + (l.cost ?? 0), 0);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const order = { id, supplierId, lines: lines.map(({ itemId, quantity, cost }) => ({ itemId, quantity: quantity as number, cost: cost ?? 0 })) };
    if (await submit(purchaseSchema, order, (v) => farmApi.post("/purchases", v))) {
      toast.success("Order saved", kes(total));
      onSaved();
    }
  };
  const lineFields = lines.flatMap((_, i) => [`lines.${i}.itemId`, `lines.${i}.quantity`, `lines.${i}.cost`]);
  if (!items.length || !suppliers.length) {
    return (
      <Sheet icon={PackageSearch} title="Order supplies" onClose={onClose}>
        <Blank icon={Truck} title={items.length ? "Add a supplier first" : "Add something to the stores first"} action={<Link to={items.length ? "/farm/suppliers" : "/farm/stores"} className="f-btn f-btn-main">Open {items.length ? "Suppliers" : "Stores"}</Link>} />
      </Sheet>
    );
  }
  return (
    <Sheet icon={PackageSearch} title="Order supplies" about="Saved here for you. Call the supplier to place it." onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={Truck} title="The supplier" done={Boolean(supplierId)}>
          <SelectField required label="From which supplier?" value={supplierId} onChange={setSupplierId} error={errorFor("supplierId")}><option value="">Choose</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</SelectField>
        </Section>
        <Section icon={PackageSearch} title="What to buy" done={lines.every((l) => l.itemId && l.quantity && l.cost !== null)}>
          {lines.map((l, i) => (
            <fieldset key={l.key} className="by-line">
              <legend>Item {i + 1}</legend>
              <SelectField required label="What?" value={l.itemId} onChange={(itemId) => change(l.key, { itemId })} error={errorFor(`lines.${i}.itemId`)}><option value="">Choose</option>{items.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}</SelectField>
              <NumberField required half label="How much?" unit={items.find((x) => x.id === l.itemId)?.unit} value={l.quantity} onChange={(quantity) => change(l.key, { quantity })} error={errorFor(`lines.${i}.quantity`)} />
              <NumberField required half label="Cost of all of it" unit="KES" step={100} value={l.cost} onChange={(cost) => change(l.key, { cost })} error={errorFor(`lines.${i}.cost`)} />
              {lines.length > 1 && <button type="button" className="f-link" onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))}><Trash2 size={16} aria-hidden="true" /> Take off the list</button>}
            </fieldset>
          ))}
          <button type="button" className="f-btn" onClick={() => setLines((all) => [...all, { key: Math.max(...all.map((l) => l.key)) + 1, itemId: "", quantity: null, cost: null }])}><Plus size={18} aria-hidden="true" /> Add another item</button>
        </Section>
        <FormError>{otherError("supplierId", ...lineFields)}</FormError>
        <Submit busy={busy}>Save order{total > 0 && `, ${kes(total)}`}</Submit>
      </form>
    </Sheet>
  );
}

function ReceiveForm({ order, onClose, onSaved }: { order: Purchase; onClose: () => void; onSaved: () => void }) {
  const [came, setCame] = useState<Record<string, number | null>>(() => Object.fromEntries(order.lines.map((l) => [l.itemId, l.quantity])));
  const [total, setTotal] = useState<number | null>(order.total);
  const [billNumber, setBillNumber] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(receiveSchema, { billNumber, total: total as number, lines: order.lines.map((l) => ({ itemId: l.itemId, received: came[l.itemId] ?? 0 })) }, (v) => farmApi.post(`/purchases/${order.id}/receive`, v))) {
      toast.success("Received", "The stores are up to date.");
      onSaved();
    }
  };
  return (
    <Sheet icon={PackageCheck} title="Goods that came" about={`${orderNo(order.number)}, ${order.supplier.name}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={PackageCheck} title="What came" done={order.lines.every((l) => came[l.itemId] !== null)}>
          {order.lines.map((l) => <NumberField key={l.itemId} label={l.name} unit={l.unit} hint={`Ordered ${amount(l.quantity, l.unit)}`} value={came[l.itemId]} onChange={(n) => setCame((c) => ({ ...c, [l.itemId]: n }))} />)}
        </Section>
        <Section icon={Receipt} title="The bill" done={total !== null}>
          <NumberField required half label="Total on the bill" unit="KES" step={100} value={total} onChange={setTotal} error={errorFor("total")} />
          <TextField half label="Number on the bill (optional)" placeholder="e.g. INV 0142" value={billNumber} onChange={setBillNumber} maxLength={40} error={errorFor("billNumber")} />
        </Section>
        <FormError>{otherError("total", "billNumber")}</FormError>
        <Submit busy={busy}>Put into the stores</Submit>
      </form>
    </Sheet>
  );
}

function PayForm({ order, onClose, onSaved }: { order: Purchase; onClose: () => void; onSaved: () => void }) {
  const [id] = useState(uuid);
  const [paidFrom, setPaidFrom] = useState<PaidFrom | null>(null);
  const when = useWhen();
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(payBillSchema, { id, happenedAt: when.moment(), paidFrom: paidFrom as PaidFrom }, (v) => farmApi.post(`/purchases/${order.id}/pay`, v))) {
      toast.success("Bill paid", kes(order.total));
      onSaved();
    }
  };
  return (
    <Sheet icon={HandCoins} title={`Pay ${kes(order.total)}`} about={`${orderNo(order.number)}, ${order.supplier.name}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <p className="fa-note">This records that you paid. The app never sends money. It becomes an expense.</p>
        <Choices required label="Paid from" value={paidFrom} onChange={setPaidFrom} options={PAID_FROM.map((p) => ({ value: p, label: PAID_FROM_LABELS[p] }))} error={errorFor("paidFrom")} />
        <WhenField when={when} error={errorFor("happenedAt")} />
        <FormError>{otherError("paidFrom", "happenedAt")}</FormError>
        <Submit busy={busy}>I paid it</Submit>
      </form>
    </Sheet>
  );
}

function CancelForm({ order, onClose, onSaved }: { order: Purchase; onClose: () => void; onSaved: () => void }) {
  const [reason, setReason] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(reasonSchema, { reason }, (v) => farmApi.post(`/purchases/${order.id}/cancel`, v))) onSaved();
  };
  return (
    <Sheet icon={Trash2} title={`Cancel ${orderNo(order.number)}?`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate><TextField required label="Why?" placeholder="e.g. Ordered twice" value={reason} onChange={setReason} error={errorFor("reason")} /><FormError>{otherError("reason")}</FormError><Submit busy={busy}>Cancel the order</Submit></form>
    </Sheet>
  );
}

/** Orders to suppliers, what came, and the bills: SmartPOS's procurement. */
export default function Buying() {
  const list = useLoad<{ purchases: Purchase[] }>(farmApi, "/purchases");
  const suppliers = useLoad<{ suppliers: Supplier[] }>(farmApi, "/suppliers");
  const stores = useLoad<StoresNow>(farmApi, "/stores");
  const [open, setOpen] = useState<{ what: "order" } | { what: "receive" | "pay" | "cancel"; order: Purchase } | null>(null);
  const close = () => setOpen(null);
  const saved = () => { close(); void list.reload(); };
  return (
    <div className="fa">
      <PageHeader title="Buying" subtitle="Order, check what came, then pay the bill once." actions={<button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ what: "order" })}><Plus size={19} aria-hidden="true" /> Order supplies</button>} />
      <Loaded state={list}>
        {({ purchases }) => {
          const waiting = purchases.filter((p) => p.status === "ordered"), bills = purchases.filter((p) => p.status === "received" && !p.paid && p.total > 0);
          return (
            <>
              <StatTiles cols={3}>
                <StatTile label="On the way" icon={Truck} tone="navy" value={waiting.length} hint={kes(waiting.reduce((n, p) => n + p.total, 0))} />
                <StatTile label="Bills to pay" icon={Receipt} tone="gold" value={bills.length} hint={kes(bills.reduce((n, p) => n + p.total, 0))} />
                <StatTile label="Orders in all" icon={PackageSearch} tone="teal" value={purchases.length} />
              </StatTiles>
              {purchases.length === 0 ? <section className="fa-card"><Blank icon={PackageSearch} title="No orders yet">Order feed or other supplies, and they reach the stores when you receive them.</Blank></section> : (
                <ul className="st-items">
                  {purchases.map((p) => (
                    <li key={p.id} className={`fa-card${p.status === "cancelled" ? " off" : ""}`}>
                      <div className="fa-card-head"><div><h2>{p.supplier.name}</h2><p className="fa-card-sub">{orderNo(p.number)}, {formatDay(p.createdAt)}</p></div>
                        <span className={`pill ${p.status === "ordered" ? "pill-blue" : p.status === "cancelled" ? "pill-gray" : p.paid ? "pill-green" : "pill-amber"}`}>{p.status === "ordered" ? "On the way" : p.status === "cancelled" ? "Cancelled" : p.paid ? "Paid" : "To pay"}</span>{p.demo && <Demo />}</div>
                      <ul className="fa-rows">{p.lines.map((l) => <li key={l.itemId}><span>{l.name}{l.received !== null && l.received !== l.quantity && <small>{amount(l.received, l.unit)} came of {amount(l.quantity, l.unit)}</small>}</span><b>{amount(l.received ?? l.quantity, l.unit)}</b></li>)}</ul>
                      <p className="fa-strong">{kes(p.total)}</p>
                      {p.paid && <p className="fa-note">Paid {formatDay(p.paid.at)} from {PAID_FROM_LABELS[p.paid.from]}{p.billNumber && `, bill ${p.billNumber}`}</p>}
                      {p.endReason && <p className="fa-note">{p.endReason}</p>}
                      {p.status === "ordered" && <div className="f-actions"><button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ what: "receive", order: p })}>It came</button>{p.supplier.phone && <a className="f-btn" href={`tel:${p.supplier.phone}`}>Call</a>}<button type="button" className="f-btn" onClick={() => setOpen({ what: "cancel", order: p })}>Cancel</button></div>}
                      {bills.includes(p) && <div className="f-actions"><button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ what: "pay", order: p })}>Pay the bill</button></div>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          );
        }}
      </Loaded>
      {open?.what === "order" && suppliers.data && stores.data && <OrderForm suppliers={suppliers.data.suppliers.filter((s) => s.active)} items={stores.data.items.filter((i) => i.active)} onClose={close} onSaved={saved} />}
      {open?.what === "receive" && <ReceiveForm order={open.order} onClose={close} onSaved={saved} />}
      {open?.what === "pay" && <PayForm order={open.order} onClose={close} onSaved={saved} />}
      {open?.what === "cancel" && <CancelForm order={open.order} onClose={close} onSaved={saved} />}
    </div>
  );
}
