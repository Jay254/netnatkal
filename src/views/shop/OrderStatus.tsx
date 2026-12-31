import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Clock, Phone, Printer } from "lucide-react";
import { formatEggs, splitEggs } from "@shared/eggs";
import { claimSchema } from "@shared/schemas";
import { lastHeldDay } from "@shared/sales";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import { Loaded } from "@/components/form/States";
import InvoicePaper from "@/components/InvoicePaper";
import type { CustomerUser } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, shopApi } from "@/services/api";
import { toast } from "@/services/toast";
import { SAYS, type ShopBusiness, type ShopOrder } from "./orders-types";
import { spokenPhone } from "./phone";
import SignedIn from "./SignedIn";
import { FarmPlace, OrderTotal, ShopCard, Soft, Title } from "./ui";

const KEPT = "flex flex-wrap items-center gap-x-2 gap-y-1";

/** Minutes and seconds until the eggs go back on sale. Calls onEnd once, so the page asks the farm again. */
function TimeLeft({ until, onEnd }: { until: string; onEnd: () => void }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((+new Date(until) - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds > 0) return;
      clearInterval(timer);
      onEnd();
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until, onEnd]);
  return <p className={KEPT}><Clock size={20} aria-hidden="true" /> We keep the eggs for you for <b data-testid="time-left" className="text-xl tabular-nums">{left === null ? "…" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</b></p>;
}

/** The customer changed their mind before paying: the eggs go back on sale. */
function CancelOrder({ order, onChanged }: { order: ShopOrder; onChanged: () => Promise<void> }) {
  const [cancelling, setCancelling] = useState(false);
  const cancel = async () => {
    setCancelling(true);
    try {
      await shopApi.post(`/orders/${order.id}/cancel`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
    await onChanged();
    setCancelling(false);
  };
  return <button type="button" className="f-link" disabled={cancelling} onClick={() => void cancel()}>Cancel this order</button>;
}

/** Paid at the farm, cash or M-Pesa: nothing to do online but come in time. */
function PayAtFarm({ order, business, onChanged }: { order: ShopOrder; business: ShopBusiness; onChanged: () => Promise<void> }) {
  return (
    <>
      <p className={KEPT}><Clock size={20} aria-hidden="true" /> We keep your eggs until the end of <b data-testid="time-left" className="text-xl">{lastHeldDay(order.reservedUntil!)}</b></p>
      <p>Pay <b>KES {order.total.toLocaleString("en-KE")}</b> in cash or by M-Pesa when you collect them. Show this page at the farm.</p>
      {business.location && <FarmPlace location={business.location} />}
      <CancelOrder order={order} onChanged={onChanged} />
    </>
  );
}

function PayNow({ order, business, onChanged }: { order: ShopOrder; business: ShopBusiness; onChanged: () => Promise<void> }) {
  const [code, setCode] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(claimSchema, { code }, (v) => shopApi.post(`/orders/${order.id}/claim`, v))) await onChanged();
  };
  return (
    <>
      <TimeLeft until={order.reservedUntil!} onEnd={onChanged} />
      <div data-testid="till" className="grid gap-3.5 rounded-xl bg-cream p-[18px] leading-snug">
        <p>In M-Pesa choose <b>Lipa na M-Pesa</b>, then <b>Buy Goods and Services</b>.</p>
        <dl className="grid grid-cols-2 gap-3 [&_dd]:font-display [&_dd]:text-2xl [&_dd]:font-semibold [&_dt]:text-[15px] [&_dt]:text-shop-brown"><div><dt>Till number</dt><dd>{business.till ?? "Call us"}</dd></div><div><dt>Amount</dt><dd>KES {order.total.toLocaleString("en-KE")}</dd></div></dl>
      </div>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField required label="M-Pesa code" hint="After paying, copy it from the M-Pesa message. We never ask for your PIN." placeholder="TLT4XK81QP" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={14} value={code} onChange={setCode} error={errorFor("code")} />
        <FormError>{otherError("code")}</FormError>
        <Submit busy={busy}>I have paid</Submit>
      </form>
      <CancelOrder order={order} onChanged={onChanged} />
    </>
  );
}

function Order({ id, user }: { id: string; user: CustomerUser }) {
  const loaded = useLoad<{ order: ShopOrder; business: ShopBusiness }>(shopApi, `/orders/${id}`);
  const { reload } = loaded;
  const status = loaded.data?.order.status;
  const cashWaiting = status === "awaiting_payment" && loaded.data?.order.payBy === "cash";
  // Staff move the order on; the customer's page follows by itself.
  useEffect(() => {
    if (!cashWaiting && status !== "checking" && status !== "paid" && status !== "ready") return;
    const timer = setInterval(() => { if (!document.hidden) void reload(); }, 20_000);
    return () => clearInterval(timer);
  }, [status, cashWaiting, reload]);
  return (
    <>
      <Link to="/orders" className="inline-flex min-h-12 items-center gap-2 font-semibold text-brand print:hidden"><ArrowLeft size={20} aria-hidden="true" /> My orders</Link>
      <Loaded state={loaded}>
        {({ order, business }) => {
          const says = SAYS[order.status], { trays, loose } = splitEggs(order.eggs);
          return (
            <>
              <ShopCard className={order.paidAt ? "print:hidden" : ""}>
                <div aria-live="polite"><Soft>Order {order.ref}</Soft><Title>{order.status === "awaiting_payment" && order.payBy === "cash" ? "Your eggs are kept for you" : says.title}</Title></div>
                <OrderTotal eggs={formatEggs(order.eggs)} total={order.total} />
                {order.status !== "awaiting_payment" ? <p>{says.text(business)}</p> : order.payBy === "cash" ? <PayAtFarm order={order} business={business} onChanged={reload} /> : <PayNow order={order} business={business} onChanged={reload} />}
                {order.status === "checking" && <Soft>Your code: <b>{order.claimedCode}</b></Soft>}
                {(order.status === "expired" || order.status === "cancelled") && <Link to="/" className="f-btn f-btn-main">Order again</Link>}
                {(order.status === "paid" || order.status === "ready") && business.location && <FarmPlace location={business.location} />}
                {business.phone && order.status !== "collected" && <a className="f-btn" href={`tel:${business.phone}`}><Phone size={20} aria-hidden="true" /> Call {spokenPhone(business.phone)}</a>}
              </ShopCard>
              {order.paidAt && (
                <>
                  <InvoicePaper business={business} number={order.invoice ?? order.ref} at={order.paidAt} name={user.name} phone={user.phone} lines={[...(trays ? [{ what: "Tray of 30 eggs", n: trays, each: order.perCrate }] : []), ...(loose ? [{ what: "Loose egg", n: loose, each: order.perLooseEgg }] : [])]}
                    discount={order.discount} total={order.total} payments={order.payments} stamp={order.status === "voided" ? "Cancelled" : "Paid"} />
                  <button type="button" className="f-btn print:hidden" onClick={() => window.print()}><Printer size={20} aria-hidden="true" /> Print or save as PDF</button>
                </>
              )}
            </>
          );
        }}
      </Loaded>
    </>
  );
}

/** One order from paying to collecting. */
export default function OrderStatus() {
  const { id } = useParams<{ id: string }>();
  return <SignedIn>{(user) => <Order id={id} user={user} />}</SignedIn>;
}
