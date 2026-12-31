import { useState, type FormEvent } from "react";
import { Phone } from "lucide-react";
import { orderSchema } from "@shared/schemas";
import { HOLD_MINUTES } from "@shared/sales";
import { Choices, FormError, NumberField, Submit } from "@/components/form/Fields";
import { useCustomer } from "@/context/session";
import { Link, useNavigate } from "@/lib/router";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { shopApi } from "@/services/api";
import type { Business } from "./landing";
import { spokenPhone } from "./phone";
import { OrderTotal } from "./ui";

type PayBy = "mpesa" | "cash";
export type Offer = { pricePerCrate: number | null; canOrder: boolean; payBy: PayBy[]; availability: "available" | "limited" | "sold_out"; business: Business };
const HAVE = { available: { label: "Available", pill: "pill-green" }, limited: { label: "Only a few trays left", pill: "pill-amber" }, sold_out: { label: "Sold out for now", pill: "pill-gray" } };
const number = (n: number) => n.toLocaleString("en-KE");
const PAY_BY = [{ value: "cash", label: "Pay when I collect" }, { value: "mpesa", label: "M-Pesa now" }] as const;
const PAY_TEXT: Record<PayBy, string> = {
  cash: "You pay cash or M-Pesa when you collect your eggs at the farm. We keep them for you until the end of tomorrow.",
  mpesa: `You pay by M-Pesa. We keep the eggs for you for ${HOLD_MINUTES} minutes while you pay, then you collect them at the farm.`,
};

/** Whether somebody can order now, and if not, why. */
export const sells = (o: Offer) => (!o.canOrder || o.pricePerCrate === null ? "no_price" : o.availability === "sold_out" ? "sold_out" : "yes");

/** What eggs cost, and ordering them. */
export default function OrderForm({ offer }: { offer: Offer }) {
  const { user } = useCustomer();
  const navigate = useNavigate();
  const [id] = useState(uuid);
  const [typed, setTrays] = useState<number | null>(1);
  const [chosen, setChosen] = useState<PayBy | null>(null);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const { pricePerCrate, availability, payBy: ways, business } = offer;
  // With only one way to pay there is nothing to choose.
  const payBy = ways.length === 1 ? ways[0] : chosen;
  const here = pricePerCrate !== null && sells(offer) === "yes";
  const trays = typed ?? 0;
  const order = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(orderSchema, { id, trays, payBy: payBy as PayBy }, (v) => shopApi.post("/orders", v))) navigate(`/orders/${id}`);
  };
  return (
    <form onSubmit={order} noValidate className="f-form text-left [&_.f-btn]:w-full">
      {pricePerCrate === null ? <p className="text-center">Call the farm for today&apos;s price.</p> : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p><b className="font-display text-[28px] font-semibold tracking-[-.02em]">KES {number(pricePerCrate)}</b> <span className="whitespace-nowrap text-coal/70">for a tray of 30 eggs</span></p>
          <p className={`pill ${HAVE[availability].pill}`}>{HAVE[availability].label}</p>
        </div>
      )}
      {here && <NumberField required label="How many trays?" value={typed} onChange={setTrays} min={1} error={errorFor("trays")} />}
      {here && user && ways.length > 1 && <Choices required label="How will you pay?" value={chosen} onChange={setChosen} options={PAY_BY} error={errorFor("payBy")} />}
      {here && <OrderTotal live eggs={`${number(trays * 30)} eggs`} total={trays * pricePerCrate} className="!border-coal/15" />}
      {here && user && payBy && <p className="text-[15px] leading-normal text-coal/70">{PAY_TEXT[payBy]}</p>}
      <FormError>{otherError("trays", ...(ways.length > 1 ? ["payBy"] : []))}</FormError>
      {otherError("trays") && user && <Link to="/orders" className="f-link">Open my orders</Link>}
      {here && (user ? <Submit busy={busy}>{payBy === "mpesa" ? "Order and pay" : "Order"}</Submit> : <Link to="/signin" className="f-btn f-btn-main">Sign in to order</Link>)}
      {!here && business.phone && <a className="f-btn f-btn-main" href={`tel:${business.phone}`}><Phone size={20} aria-hidden="true" /> Call {spokenPhone(business.phone)}</a>}
    </form>
  );
}
