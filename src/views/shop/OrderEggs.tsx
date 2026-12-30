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
  const open = (o: Offer) => o.canOrder && o.availability !== "sold_out";
  const business = offer.data?.business;
  return (
    <div className="sh-home">
      <div className="sh-hero">
        <h1>Fresh eggs from our farm in Chematich</h1>
        <EggStack trays={offer.data && !open(offer.data) ? 0 : trays} />
      </div>
      <div className="sh-counter">
        <section className="sh-card" aria-label="Eggs by the tray">
          <Loaded state={offer}>
            {(data) => {
              const { pricePerCrate, availability } = data;
              const here = open(data);
              const asks = here && !!user && ways.length > 1;
              return (
                <form className={`f-form sh-order${asks ? " asks" : ""}${here ? "" : " shut"}`} onSubmit={order} noValidate>
                  {pricePerCrate === null ? <p className="sh-offer">Call the farm for today&apos;s price.</p> : (
                    <div className="sh-offer">
                      <p className={`pill ${HAVE[availability].pill}`}>{HAVE[availability].label}</p>
                      <p className="sh-price"><b><small>KES</small> {number(pricePerCrate)}</b><span>for a tray of 30 eggs</span></p>
                    </div>
                  )}
                  {here && pricePerCrate !== null && (
                    <>
                      <div className="sh-many"><NumberField required label="How many trays?" value={typed} onChange={setTrays} min={1} error={errorFor("trays")} /></div>
                      <p className="sh-total" aria-live="polite"><span>{number(trays * 30)} eggs</span><b>KES {number(trays * pricePerCrate)}</b></p>
                    </>
                  )}
                  {asks && <div className="sh-pay"><Choices required label="How will you pay?" value={chosen} onChange={setChosen} options={PAY_BY} error={errorFor("payBy")} /></div>}
                  <div className="sh-go">
                    {here && (user ? <Submit busy={busy}>{payBy === "mpesa" ? "Order and pay" : "Order"}</Submit> : <Link to="/signin" className="f-btn f-btn-main f-btn-huge">Sign in to order</Link>)}
                    {!here && data.business.phone && <a className="f-btn f-btn-main f-btn-huge" href={`tel:${data.business.phone}`}><Phone size={22} aria-hidden="true" /> Call {spokenPhone(data.business.phone)}</a>}
                  </div>
                  <div className="sh-note">
                    <FormError>{otherError("trays", ...(ways.length > 1 ? ["payBy"] : []))}</FormError>
                    {otherError("trays") && user && <Link to="/orders" className="f-link">Open my orders</Link>}
                    {here && user && payBy && <p className="sh-soon">{PAY_TEXT[payBy]}</p>}
                  </div>
                </form>
              );
            }}
          </Loaded>
        </section>
      </div>
      <section className="sh-how" aria-labelledby="how">
        <h2 id="how">From order to eggs</h2>
        <ol>
          <li><h3>Order your trays</h3><p>{user ? "Say how many you want and press Order." : "Say how many you want and sign in with your phone number."}</p></li>
          <li><h3>We keep them for you</h3><p>Your eggs wait at the farm until the end of the next day.</p></li>
          <li><h3>Collect and pay</h3><p>Pay in cash or by M-Pesa at the farm.{ways.includes("mpesa") && ` You can also pay by M-Pesa when you order: you then have ${HOLD_MINUTES} minutes to pay.`}</p></li>
        </ol>
        {(business?.location || business?.phone) && (
          <div className="sh-find">
            {business.location && <p><MapPin size={22} aria-hidden="true" /> {business.location}</p>}
            {business.phone && <a href={`tel:${business.phone}`}><Phone size={20} aria-hidden="true" /> Call {spokenPhone(business.phone)}</a>}
          </div>
        )}
      </section>
    </div>
  );
}
