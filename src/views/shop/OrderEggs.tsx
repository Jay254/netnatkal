import { useState, type FormEvent } from "react";
import { MapPin, Phone } from "lucide-react";
import { orderSchema } from "@shared/schemas";
import { HOLD_MINUTES } from "@shared/sales";
import { Choices, FormError, NumberField, Submit } from "@/components/form/Fields";
import { Loaded } from "@/components/form/States";
import { useCustomer } from "@/context/session";
import { Link, useNavigate } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { shopApi } from "@/services/api";
import EggStack from "./EggStack";
import { spokenPhone } from "./phone";

type PayBy = "mpesa" | "cash";
type Offer = { pricePerCrate: number | null; canOrder: boolean; payBy: PayBy[]; availability: "available" | "limited" | "sold_out"; business: { name: string; phone: string | null; location: string | null } };
const HAVE = { available: { label: "Available", pill: "pill-green" }, limited: { label: "Only a few trays left", pill: "pill-amber" }, sold_out: { label: "Sold out for now", pill: "pill-gray" } };
const number = (n: number) => n.toLocaleString("en-KE");
const PAY_BY = [{ value: "cash", label: "Pay when I collect" }, { value: "mpesa", label: "M-Pesa now" }] as const;
const PAY_TEXT: Record<PayBy, string> = {
  cash: "You pay cash or M-Pesa when you collect your eggs at the farm. We keep them for you until the end of tomorrow.",
  mpesa: `You pay by M-Pesa. We keep the eggs for you for ${HOLD_MINUTES} minutes while you pay, then you collect them at the farm.`,
};

/** The customer's first page: what eggs cost, and ordering them. */
export default function OrderEggs() {
  const offer = useLoad<Offer>(shopApi, "/offer");
  const { user } = useCustomer();
  const navigate = useNavigate();
  const [id] = useState(uuid);
  const [typed, setTrays] = useState<number | null>(1);
  const [chosen, setChosen] = useState<PayBy | null>(null);
  // With only one way to pay there is nothing to choose.
  const ways = offer.data?.payBy ?? [];
  const payBy = ways.length === 1 ? ways[0] : chosen;
  const { busy, submit, errorFor, otherError } = useSubmit();
  const trays = typed ?? 0;
  const order = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(orderSchema, { id, trays, payBy: payBy as PayBy }, (v) => shopApi.post("/orders", v))) navigate(`/orders/${id}`);
  };
  return (
    <div className="sh-home">
      <div className="sh-hero">
        <h1>Fresh eggs, straight from the farm</h1>
        <EggStack trays={trays} />
      </div>
      <section className="sh-card" aria-label="Eggs by the tray">
        <Loaded state={offer}>
          {({ pricePerCrate, canOrder, availability, business }) => {
            const here = canOrder && availability !== "sold_out";
            return (
              <form className="f-form sh-order" onSubmit={order} noValidate>
                {pricePerCrate === null ? <p>Call the farm for today&apos;s price.</p> : (
                  <>
                    <p className={`pill ${HAVE[availability].pill}`}>{HAVE[availability].label}</p>
                    <p className="sh-price"><b><small>KES</small> {number(pricePerCrate)}</b><span>for a tray of 30 eggs</span></p>
                    <NumberField required label="How many trays?" value={typed} onChange={setTrays} min={1} error={errorFor("trays")} />
                    <p className="sh-total" aria-live="polite"><span>{number(trays * 30)} eggs</span><b>KES {number(trays * pricePerCrate)}</b></p>
                  </>
                )}
                {here && user && ways.length > 1 && <Choices required label="How will you pay?" value={chosen} onChange={setChosen} options={PAY_BY} error={errorFor("payBy")} />}
                <FormError>{otherError("trays", ...(ways.length > 1 ? ["payBy"] : []))}</FormError>
                {otherError("trays") && user && <Link to="/orders" className="f-link">Open my orders</Link>}
                {here && (user ? <Submit busy={busy}>{payBy === "cash" ? "Order" : "Order and pay"}</Submit> : <Link to="/signin" className="f-btn f-btn-main f-btn-huge">Sign in to order</Link>)}
                {business.phone && <a className={`f-btn${here ? "" : " f-btn-main f-btn-huge"}`} href={`tel:${business.phone}`}><Phone size={22} aria-hidden="true" /> Call {spokenPhone(business.phone)}</a>}
                {here && payBy && <p className="sh-soon">{PAY_TEXT[payBy]}</p>}
                {business.location && <p className="sh-where"><MapPin size={20} aria-hidden="true" /> {business.location}</p>}
              </form>
            );
          }}
        </Loaded>
      </section>
    </div>
  );
}
