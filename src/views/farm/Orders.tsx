import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, CheckCircle2, Clock, HandCoins, PackageCheck, PackageOpen, XCircle, type LucideIcon } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { payOrderSchema, reasonSchema } from "@shared/schemas";
import { invoiceNo, lastHeldDay, orderRef } from "@shared/sales";
import { formatMoment } from "@shared/time";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import { PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { timeOf } from "./egg-entries";
import { Demo } from "./Badges";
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
    <Sheet icon={HandCoins} title={`Payment from ${order.customerName}`} about={`${formatEggs(order.eggs)}, ${kes(order.total)}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        {order.claimedCode && <p className="fa-notice"><BadgeCheck size={20} aria-hidden="true" /> <span>They typed the code <b>{order.claimedCode}</b>. Find it on the Till first: the same code, and exactly {kes(order.total)}.</span></p>}
        <PayFields pay={pay} total={order.total} errorFor={errorFor} />
        <FormError>{refused ?? otherError("code", "payments.0.code", "payments.1.code", "payments.0.amount", "payments.1.amount")}</FormError>
        {user?.role === "owner" && Boolean(refused || override) && <TextField required label="Accept it anyway? Say why" value={override} onChange={setOverride} />}
        <Submit busy={busy}>{order.claimedCode ? "I found it: it is paid" : `Take ${kes(order.total)}`}</Submit>
      </form>
    </Sheet>
  );
}

function CancelOrder({ order, onClose, onSaved }: { order: Sale; onClose: () => void; onSaved: () => void }) {
  const [reason, setReason] = useState(order.claimedCode ? "The code is not on the Till" : "");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(reasonSchema, { reason }, (v) => farmApi.post(`/orders/${order.id}/cancel`, v))) {
      toast.success("Order cancelled");
      onSaved();
    }
  };
  return (
    <Sheet icon={XCircle} title="Cancel this order?" about={`${order.customerName}, ${formatEggs(order.eggs)}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <p className="fa-note">Nobody has paid for it, so no money moves. The eggs are free to sell again.</p>
        <TextField required label="Why?" placeholder="e.g. The customer changed their mind" value={reason} onChange={setReason} error={errorFor("reason")} />
        <FormError>{otherError("reason")}</FormError>
        <Submit busy={busy}>Cancel the order</Submit>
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
      {(o.demo || o.channel === "online") && <p className="od-tags">{o.channel === "online" && <span className="pill pill-blue">Online</span>}{o.channel === "online" && o.payBy === "cash" && <span className="pill pill-amber">Pays on collection</span>}{o.demo && <Demo />}</p>}
      {money(o) && (o.status === "checking" || o.status === "awaiting_payment") ? (
        <>
          <p className="fa-note">{o.claimedCode ? <>Code <b>{o.claimedCode}</b>, sent {formatMoment(o.claimedAt!)}</> : o.payBy === "cash" ? `Kept to the end of ${lastHeldDay(o.reservedUntil!)}` : `Kept until ${timeOf(o.reservedUntil!)}`}. {kes(o.total)}</p>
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
  const column = (title: string, Icon: LucideIcon, tone: string, orders: (Sale | WorkerOrder)[], empty: string) => (
    <section className={`od-col tone-${tone}`} aria-label={title}>
      <h3><Icon size={18} aria-hidden="true" /> {title} <span className="fa-count">{orders.length}</span></h3>
      {orders.length ? <ul>{orders.map(ticket)}</ul> : <p className="od-empty">{empty}</p>}
    </section>
  );

  return (
    <div className="fa">
      <PageHeader title="Orders" subtitle="Eggs that are paid for and still in the store. Hand over only what is on this page." />
      <Loaded state={board}>
        {({ orders, done }) => {
          const unpaid = orders.filter((o) => o.status === "checking" || o.status === "awaiting_payment");
          const paid = orders.filter((o) => o.status === "paid"), ready = orders.filter((o) => o.status === "ready");
          const eggs = (list: Board["orders"]) => formatEggs(list.reduce((n, o) => n + o.eggs, 0));
          return (
            <>
              <StatTiles cols={3}>
                <StatTile label="To pack" icon={PackageOpen} tone="gold" value={paid.length} hint={eggs(paid)} />
                <StatTile label="Ready" icon={PackageCheck} tone="green" value={ready.length} hint={eggs(ready)} />
                <StatTile label="Collected today" icon={CheckCircle2} tone="teal" value={done.length} hint={eggs(done)} />
              </StatTiles>
              <div className={`od${manages ? " three" : ""}`}>
                {manages && column("Not paid yet", Clock, "navy", unpaid, "No unpaid orders.")}
                {column("Paid, to pack", PackageOpen, "gold", paid, "Nothing to pack.")}
                {column("Ready to collect", PackageCheck, "green", ready, "Nothing packed and waiting.")}
              </div>
              {done.length > 0 && (
                <section className="fa-card" aria-label="Collected today">
                  <header className="fa-card-head"><h2>Collected today</h2></header>
                  <ul className="fa-rows">{done.map((o) => <li key={o.id}><span>{manages ? <Link to={`/farm/sales/${o.id}`} className="f-link">{o.customerName}</Link> : o.customerName}<small>{timeOf(o.collectedAt!)}{o.handedOverBy && `, handed over by ${o.handedOverBy}`}</small></span><b>{formatEggs(o.eggs)}</b></li>)}</ul>
                </section>
              )}
            </>
          );
        }}
      </Loaded>
      {open?.what === "pay" && <TakePayment order={open.order} onClose={() => setOpen(null)} onSaved={saved} />}
      {open?.what === "cancel" && <CancelOrder order={open.order} onClose={() => setOpen(null)} onSaved={saved} />}
    </div>
  );
}
