import { useState, type FormEvent, type ReactNode } from "react";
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
import { OrderTotal, ShopCard, WIDE } from "./ui";

type PayBy = "mpesa" | "cash";
type Offer = { pricePerCrate: number | null; canOrder: boolean; payBy: PayBy[]; availability: "available" | "limited" | "sold_out"; business: { name: string; phone: string | null; location: string | null } };
const HAVE = { available: { label: "Available", pill: "pill-green" }, limited: { label: "Only a few trays left", pill: "pill-amber" }, sold_out: { label: "Sold out for now", pill: "pill-gray" } };
const number = (n: number) => n.toLocaleString("en-KE");
const PAY_BY = [{ value: "cash", label: "Pay when I collect" }, { value: "mpesa", label: "M-Pesa now" }] as const;
const PAY_TEXT: Record<PayBy, string> = {
  cash: "You pay cash or M-Pesa when you collect your eggs at the farm. We keep them for you until the end of tomorrow.",
  mpesa: `You pay by M-Pesa. We keep the eggs for you for ${HOLD_MINUTES} minutes while you pay, then you collect them at the farm.`,
};

const open = (o: Offer) => o.canOrder && o.availability !== "sold_out";

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[44px_minmax(0,1fr)] content-start">
      <span aria-hidden="true" className="font-display text-[40px] font-semibold leading-[.8] text-shop-tray">{n}</span>
      <div><h3 className="font-display text-[19px] font-semibold leading-tight">{title}</h3><p className="mt-1.5 max-w-[34ch] leading-normal text-shop-brown">{children}</p></div>
    </li>
  );
}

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
  const business = offer.data?.business;
  return (
    <>
      <div className="bg-brand-yolk">
        <div className={`${WIDE} grid grid-cols-[minmax(0,1fr)] gap-3.5 pt-5 lg:grid-cols-2 lg:items-center lg:gap-8`}>
          <h1 className="max-w-[7em] text-balance font-display text-[clamp(36px,11.6vw,56px)] font-semibold leading-none tracking-[-.03em] lg:pb-9 lg:text-[clamp(56px,6vw,76px)]">Fresh eggs from our farm in Chematich</h1>
          <EggStack trays={offer.data && !open(offer.data) ? 0 : trays} />
        </div>
      </div>
      <div className="relative">
        {/* The yolk ends behind the counter. */}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-[72px] top-0 bg-brand-yolk" />
        <div className={WIDE}>
          <ShopCard label="Eggs by the tray" className="lg:min-h-[166px]">
            <Loaded state={offer}>
              {(data) => {
                const { pricePerCrate, availability } = data;
                const here = open(data) && pricePerCrate !== null;
                const asks = here && !!user && ways.length > 1;
                return (
                  <form onSubmit={order} noValidate className={`f-form grid grid-cols-[minmax(0,1fr)] gap-3.5 lg:items-end lg:gap-x-8 lg:gap-y-5 ${here ? "lg:grid-cols-[auto_minmax(200px,250px)_minmax(150px,1fr)_minmax(200px,250px)]" : "lg:grid-cols-[minmax(0,1fr)_280px]"}`}>
                    {pricePerCrate === null ? <p>Call the farm for today&apos;s price.</p> : (
                      <div className="relative grid justify-items-start gap-2.5">
                        <p className={`pill ${HAVE[availability].pill} max-lg:absolute max-lg:right-0 max-lg:top-0`}>{HAVE[availability].label}</p>
                        <p className="grid whitespace-nowrap"><b className="font-display text-[45px] font-semibold leading-none tracking-[-.03em]"><small className="text-[22px] tracking-normal">KES</small> {number(pricePerCrate)}</b><span className="text-shop-brown">for a tray of 30 eggs</span></p>
                      </div>
                    )}
                    {here && (
                      <>
                        <NumberField required label="How many trays?" value={typed} onChange={setTrays} min={1} error={errorFor("trays")} />
                        <OrderTotal live eggs={`${number(trays * 30)} eggs`} total={trays * pricePerCrate} className={`lg:grid lg:justify-self-end lg:justify-items-end lg:gap-0.5 lg:border-0 lg:p-0 ${asks ? "lg:col-start-3 lg:row-start-2" : ""}`} />
                      </>
                    )}
                    {asks && <div className="lg:col-span-2 lg:col-start-3 lg:row-start-1"><Choices required label="How will you pay?" value={chosen} onChange={setChosen} options={PAY_BY} error={errorFor("payBy")} /></div>}
                    <div className={`empty:hidden [&_.f-btn]:w-full ${asks ? "lg:col-start-4 lg:row-start-2" : ""}`}>
                      {here && (user ? <Submit busy={busy}>{payBy === "mpesa" ? "Order and pay" : "Order"}</Submit> : <Link to="/signin" className="f-btn f-btn-main">Sign in to order</Link>)}
                      {!here && data.business.phone && <a className="f-btn f-btn-main" href={`tel:${data.business.phone}`}><Phone size={20} aria-hidden="true" /> Call {spokenPhone(data.business.phone)}</a>}
                    </div>
                    <div className={`grid gap-2.5 empty:hidden ${asks ? "lg:col-span-2 lg:col-start-1 lg:row-start-2" : "lg:col-span-full"}`}>
                      <FormError>{otherError("trays", ...(ways.length > 1 ? ["payBy"] : []))}</FormError>
                      {otherError("trays") && user && <Link to="/orders" className="f-link">Open my orders</Link>}
                      {here && user && payBy && <p className="leading-normal">{PAY_TEXT[payBy]}</p>}
                    </div>
                  </form>
                );
              }}
            </Loaded>
          </ShopCard>
        </div>
      </div>
      <section aria-labelledby="how" className={`${WIDE} py-11 lg:py-16`}>
        <h2 id="how" className="font-display text-[32px] font-semibold leading-tight tracking-[-.02em] text-brand lg:text-[45px]">From order to eggs</h2>
        <ol className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-3 lg:gap-10">
          <Step n={1} title="Order your trays">{user ? "Say how many you want and press Order." : "Say how many you want and sign in with your phone number."}</Step>
          <Step n={2} title="We keep them for you">Your eggs wait at the farm until the end of the next day.</Step>
          <Step n={3} title="Collect and pay">Pay in cash or by M-Pesa at the farm.{ways.includes("mpesa") && ` You can also pay by M-Pesa when you order: you then have ${HOLD_MINUTES} minutes to pay.`}</Step>
        </ol>
      </section>
      {(business?.location || business?.phone) && (
        <section aria-label="Where we are" className="bg-brand-deep text-white [--focus:#fff]">
          <div className={`${WIDE} grid gap-5 py-8 sm:flex sm:items-center sm:justify-between lg:py-10`}>
            {business.location && <p className="flex items-start gap-2.5 font-display text-[19px] font-semibold leading-snug"><MapPin size={24} aria-hidden="true" className="shrink-0 text-brand-yolk" /> {business.location}</p>}
            {business.phone && <a href={`tel:${business.phone}`} className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2.5 rounded-full border border-white px-6 font-semibold transition hover:bg-white/10 active:scale-95"><Phone size={18} aria-hidden="true" /> Call {spokenPhone(business.phone)}</a>}
          </div>
        </section>
      )}
    </>
  );
}
