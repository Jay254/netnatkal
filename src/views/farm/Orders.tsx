import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, CheckCircle2, Clock, HandCoins, PackageCheck, PackageOpen, XCircle, type LucideIcon } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { payOrderSchema, reasonSchema } from "@shared/schemas";
import { invoiceNo, lastHeldDay, orderRef } from "@shared/sales";
import { formatMoment } from "@shared/time";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import { PageHeader } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { timeOf } from "./egg-entries";
import { kes } from "./flock-types";
import { PayFields, usePayment } from "./parts";
import type { Sale, WorkerOrder } from "./sales-types";

type Board = { orders: (Sale | WorkerOrder)[]; done: (Sale | WorkerOrder)[] };
const money = (o: Sale | WorkerOrder): o is Sale => "total" in o;

function TakePayment({ order, onClose, onSaved }: { order: Sale; onClose: () => void; onSaved: () => void }) {
  const { user } = useStaff();
  const pay = usePayment(order.claimedCode ?? "");
  const [override, setOverride] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const refused = errorFor("override");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(payOrderSchema, { payments: pay.payments(order.total), override: override || null }, (v) => farmApi.post(`/orders/${order.id}/pay`, v))) {
      toast.success("Payment saved", `${order.customerName}: ${kes(order.total)}`);
      onSaved();
    }
  };
  return (
    <Sheet icon={HandCoins} title={`Payment: ${order.customerName}`} about={`${formatEggs(order.eggs)} · ${kes(order.total)}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        {order.claimedCode && <p className="fa-notice"><BadgeCheck size={20} aria-hidden="true" /> <span>Code given: <b>{order.claimedCode}</b> · Check the Till: same code, exactly {kes(order.total)}</span></p>}
        <PayFields pay={pay} total={order.total} errorFor={errorFor} />
        <FormError>{refused ?? otherError("code", "payments.0.code", "payments.1.code", "payments.0.amount", "payments.1.amount")}</FormError>
        {user?.role === "owner" && Boolean(refused || override) && <TextField required label="Override reason" value={override} onChange={setOverride} />}
        <Submit busy={busy}>{order.claimedCode ? "Confirm paid" : `Save payment · ${kes(order.total)}`}</Submit>
      </form>
    </Sheet>
  );
}

function CancelOrder({ order, onClose, onSaved }: { order: Sale; onClose: () => void; onSaved: () => void }) {
  const [reason, setReason] = useState(order.claimedCode ? "Code not on Till" : "");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(reasonSchema, { reason }, (v) => farmApi.post(`/orders/${order.id}/cancel`, v))) {
      toast.success("Order cancelled");
      onSaved();
    }
  };
  return (
    <Sheet icon={XCircle} title="Cancel order" about={`${order.customerName} · ${formatEggs(order.eggs)}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <p className="fa-note">Unpaid · Eggs go back to free stock</p>
        <TextField required label="Reason" placeholder="e.g. Customer changed mind" value={reason} onChange={setReason} error={errorFor("reason")} />
        <FormError>{otherError("reason")}</FormError>
        <Submit busy={busy}>Cancel order</Submit>
      </form>
    </Sheet>
  );
}

/** Paid orders waiting for their eggs, in the order they came: SmartPOS's kitchen board, for the egg store. */
export default function Orders() {
  const { user } = useStaff();
  const board = useLoad<Board>(farmApi, "/orders");
  const { reload } = board;
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<{ what: "pay" | "cancel"; order: Sale } | null>(null);
  const manages = user?.role !== "worker";

  // New orders come in while this is open.
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) void reload(); }, 30_000);
    return () => clearInterval(timer);
  }, [reload]);

  const move = async (o: Sale | WorkerOrder, step: "ready" | "hand-over") => {
    setBusy(o.id);
    try {
      await farmApi.post(`/orders/${o.id}/${step}`);
      toast.success(step === "ready" ? "Packed" : "Handed over", `${o.customerName}: ${formatEggs(o.eggs)}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
    await reload();
    setBusy(null);
  };
  const saved = () => { setOpen(null); void reload(); };

  const ticket = (o: Sale | WorkerOrder) => (
    <li key={o.id} className="od-ticket">
      <p className="od-top"><b>{o.number === null ? orderRef(o.id) : invoiceNo(o.number)}</b><span>{timeOf(o.paidAt ?? o.enteredAt)}</span></p>
      <p className="od-eggs">{formatEggs(o.eggs)}</p>
      <p className="od-who">{o.customerName}{money(o) && o.customerPhone && <a href={`tel:${o.customerPhone}`}>{o.customerPhone}</a>}</p>
      {o.note && <p className="fa-note">“{o.note}”</p>}
      {o.channel === "online" && <p className="od-tags"><span className="pill pill-blue">Online</span>{o.payBy === "cash" && <span className="pill pill-amber">Cash on collection</span>}</p>}
      {money(o) && (o.status === "checking" || o.status === "awaiting_payment") ? (
        <>
          <p className="fa-note">{o.claimedCode ? <>M-Pesa code: <b>{o.claimedCode}</b> · Sent: {formatMoment(o.claimedAt!)}</> : `Held until: ${o.payBy === "cash" ? `end of ${lastHeldDay(o.reservedUntil!)}` : timeOf(o.reservedUntil!)}`} · {kes(o.total)}</p>
          <div className="f-actions"><button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ what: "pay", order: o })}>{o.claimedCode ? "Check payment" : "Take payment"}</button><button type="button" className="f-btn" onClick={() => setOpen({ what: "cancel", order: o })}>Cancel</button></div>
        </>
      ) : (
        <div className="f-actions">
          {o.status === "paid" && <button type="button" className="f-btn" disabled={busy === o.id} onClick={() => void move(o, "ready")}>Packed</button>}
          <button type="button" className="f-btn f-btn-main" disabled={busy === o.id} onClick={() => void move(o, "hand-over")}>Hand over</button>
        </div>
      )}
    </li>
  );
  const eggs = (list: Board["orders"]) => formatEggs(list.reduce((n, o) => n + o.eggs, 0));
  const column = (title: string, Icon: LucideIcon, tone: string, orders: (Sale | WorkerOrder)[]) => (
    <section className={`od-col tone-${tone}`} aria-label={title}>
      <h3><Icon size={18} aria-hidden="true" /> {title}: {orders.length} <small>{eggs(orders)}</small></h3>
      {orders.length ? <ul>{orders.map(ticket)}</ul> : <p className="od-empty">None</p>}
    </section>
  );

  return (
    <div className="fa">
      <PageHeader title="Orders" subtitle="Paid orders in store · Hand over only from here" />
      <Loaded state={board}>
        {({ orders, done }) => {
          const unpaid = orders.filter((o) => o.status === "checking" || o.status === "awaiting_payment");
          const paid = orders.filter((o) => o.status === "paid"), ready = orders.filter((o) => o.status === "ready");
          return (
            <>
              <div className={`od${manages ? " three" : ""}`}>
                {manages && column("Unpaid", Clock, "navy", unpaid)}
                {column("To pack", PackageOpen, "gold", paid)}
                {column("Ready", PackageCheck, "green", ready)}
              </div>
              <section className="fa-card" aria-label="Collected today">
                <header className="fa-card-head"><span className="fa-icon"><CheckCircle2 size={20} aria-hidden="true" /></span><h2>Collected today: {done.length}</h2><span className="od-sum">{eggs(done)}</span></header>
                {done.length === 0 ? <p className="fa-note">None</p> : <ul className="fa-rows">{done.map((o) => <li key={o.id}><span>{manages ? <Link to={`/farm/sales/${o.id}`} className="f-link">{o.customerName}</Link> : o.customerName}<small>{timeOf(o.collectedAt!)}{o.handedOverBy && ` · Handed over by: ${o.handedOverBy}`}</small></span><b>{formatEggs(o.eggs)}</b></li>)}</ul>}
              </section>
            </>
          );
        }}
      </Loaded>
      {open?.what === "pay" && <TakePayment order={open.order} onClose={() => setOpen(null)} onSaved={saved} />}
      {open?.what === "cancel" && <CancelOrder order={open.order} onClose={() => setOpen(null)} onSaved={saved} />}
    </div>
  );
}
