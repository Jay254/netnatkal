import { useState, type FormEvent } from "react";
import { Building2, CalendarClock, HeartPulse, Smartphone, Tag } from "lucide-react";
import { COMPANY } from "@shared/brand";
import { businessSchema, priceSchema } from "@shared/schemas";
import { formatDay, fromFarmInput, toFarmInput } from "@shared/time";
import { Choices, DateField, FormError, NumberField, Submit, TextField } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import { PageHeader } from "@/components/page/Page";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { kes } from "./flock-types";

type Price = { perCrate: number; perLooseEgg: number; effectiveFrom: string };
type Prices = { current: Price | null; history: (Price & { id: string; setBy: string | null })[] };
type Business = { name: string; phone: string | null; location: string | null; kraPin: string | null; till: string | null; vetName: string | null; vetPhone: string | null };
function PriceForm({ prices, onSaved }: { prices: Prices; onSaved: () => void }) {
  const [perCrate, setPerCrate] = useState(prices.current?.perCrate ?? null);
  const [perLooseEgg, setPerLooseEgg] = useState(prices.current?.perLooseEgg ?? null);
  const [start, setStart] = useState<"now" | "later">("now");
  const [when, setWhen] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const effectiveFrom = start === "now" ? null : when ? fromFarmInput(when).toISOString() : "";
    if (await submit(priceSchema, { perCrate: perCrate as number, perLooseEgg: perLooseEgg as number, effectiveFrom }, (v) => farmApi.post("/settings/price", v))) {
      toast.success("Price saved");
      onSaved();
    }
  };
  return (
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={Tag} title="Price" done={Boolean(perCrate && perLooseEgg)}>
          <NumberField required half label="Tray (30)" unit="KES" step={10} value={perCrate} onChange={setPerCrate} error={errorFor("perCrate")} />
          <NumberField required half label="Egg" unit="KES" value={perLooseEgg} onChange={setPerLooseEgg} error={errorFor("perLooseEgg")} />
        </Section>
        <Section icon={CalendarClock} title="Start" step="Start" done="auto">
          <Choices label="Starts" value={start} onChange={setStart} options={[{ value: "now", label: "Now" }, { value: "later", label: "Later" }]} />
          {start === "later" && <DateField time required label="From" min={toFarmInput()} value={when} onChange={setWhen} error={errorFor("effectiveFrom")} />}
        </Section>
        <FormError>{otherError("perCrate", "perLooseEgg", ...(start === "later" ? ["effectiveFrom"] : []))}</FormError>
        <Submit busy={busy}>Save price</Submit>
      </form>
  );
}

function BusinessForm({ business, onSaved }: { business: Business; onSaved: () => void }) {
  const [name, setName] = useState(business.name);
  const [phone, setPhone] = useState(business.phone ?? "");
  const [location, setLocation] = useState(business.location ?? "");
  const [kraPin, setKraPin] = useState(business.kraPin ?? "");
  const [till, setTill] = useState(business.till ?? "");
  const [vetName, setVetName] = useState(business.vetName ?? "");
  const [vetPhone, setVetPhone] = useState(business.vetPhone ?? "");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(businessSchema, { name, phone, location, kraPin, till, vetName, vetPhone }, (v) => farmApi.put("/settings/business", v))) {
      toast.success("Details saved");
      onSaved();
    }
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <Section icon={Building2} title="Business" step="Business" done={Boolean(name && phone && location)}>
        <TextField required label="Business name" placeholder={`e.g. ${COMPANY}`} value={name} onChange={setName} error={errorFor("name")} />
        <TextField half label="Phone" type="tel" value={phone} onChange={setPhone} placeholder="0712 345 678" error={errorFor("phone")} />
        <TextField half label="Location" value={location} onChange={setLocation} placeholder="e.g. Chematich, near Kitale" error={errorFor("location")} />
      </Section>
      <Section icon={Smartphone} title="Tax and payment" done={Boolean(kraPin && till)}>
        <TextField half label="KRA PIN" placeholder="e.g. P051234567X" value={kraPin} onChange={setKraPin} autoCapitalize="characters" error={errorFor("kraPin")} />
        <TextField half label="M-Pesa Till" placeholder="123456" inputMode="numeric" value={till} onChange={setTill} hint="Lets customers pay the Till when they order" error={errorFor("till")} />
      </Section>
      <Section icon={HeartPulse} title="Vet" step="Vet" done={Boolean(vetName && vetPhone)}>
        <TextField half label="Vet" placeholder="Name" value={vetName} onChange={setVetName} hint="Staff only · Call button on Health" error={errorFor("vetName")} />
        <TextField half label="Vet phone" placeholder="0712 345 678" type="tel" value={vetPhone} onChange={setVetPhone} error={errorFor("vetPhone")} />
      </Section>
      <FormError>{otherError("name", "phone", "location", "kraPin", "till", "vetName", "vetPhone")}</FormError>
      <Submit busy={busy}>Save details</Submit>
    </form>
  );
}

const NOT_SET = <span className="st-none">Not set</span>;
/**
 * Owner only: the business's details and its egg price, in one card. How eggs are counted (whole farm or per group) is
 * still a setting on the server, but has no screen: the farm counts the whole farm.
 */
export default function Settings() {
  const prices = useLoad<Prices>(farmApi, "/settings/price");
  const business = useLoad<Business>(farmApi, "/settings/business");
  const [open, setOpen] = useState<"price" | "business" | null>(null);
  // Read once when the page opened: only used to mark prices that hadn't started then.
  const [opened] = useState(() => Date.now());
  const close = () => setOpen(null);
  const saved = (reload: () => void) => () => {
    close();
    reload();
  };
  const price = prices.data?.current;
  const history = prices.data?.history ?? [];
  return (
    <div className="fa st-set">
      <PageHeader title="Settings" subtitle="Business details · Egg price" />
      <section className="fa-card st-card" aria-label="Business details">
        <header className="fa-card-head"><span className="fa-icon"><Building2 size={21} aria-hidden="true" /></span><h2>Business details</h2></header>
        <Loaded state={business}>
          {(d) => (
            <dl className="fa-facts">
              <div><dt>Name</dt><dd>{d.name}</dd></div>
              <div><dt>Phone</dt><dd>{d.phone ?? NOT_SET}</dd></div>
              <div><dt>Location</dt><dd>{d.location ?? NOT_SET}</dd></div>
              <div><dt>KRA PIN</dt><dd>{d.kraPin ?? NOT_SET}</dd></div>
              <div><dt>M-Pesa Till</dt><dd>{d.till ?? NOT_SET}</dd></div>
              <div><dt>Vet</dt><dd>{[d.vetName, d.vetPhone].filter(Boolean).join(" · ") || NOT_SET}</dd></div>
              <div><dt>Egg price</dt><dd>{prices.data ? price ? <>{kes(price.perCrate)} tray<small>{kes(price.perLooseEgg)} egg</small></> : NOT_SET : "-"}</dd></div>
            </dl>
          )}
        </Loaded>
        {history.length > 0 && (
          <details className="fa-more">
            <summary>Price history</summary>
            <ul className="fa-rows">
              {history.map((p) => (
                <li key={p.id}><span>From {formatDay(p.effectiveFrom)}{+new Date(p.effectiveFrom) > opened && <span className="pill pill-gold st-pill">Starts later</span>}<small>By: {p.setBy ?? "-"}</small></span><b>{kes(p.perCrate)}<small>Egg: {kes(p.perLooseEgg)}</small></b></li>
              ))}
            </ul>
          </details>
        )}
        <div className="f-actions">
          <button type="button" className="f-btn" disabled={!business.data} onClick={() => setOpen("business")}><Building2 size={18} aria-hidden="true" /> Change details</button>
          <button type="button" className="f-btn" disabled={!prices.data} onClick={() => setOpen("price")}><Tag size={18} aria-hidden="true" /> Change price</button>
        </div>
      </section>
      {open === "price" && prices.data && <Sheet icon={Tag} title="Egg price" about="Past sales keep their price" onClose={close}><PriceForm prices={prices.data} onSaved={saved(prices.reload)} /></Sheet>}
      {open === "business" && business.data && <Sheet icon={Building2} title="Business details" about="Customers see: name, phone, location" onClose={close}><BusinessForm business={business.data} onSaved={saved(business.reload)} /></Sheet>}
    </div>
  );
}
