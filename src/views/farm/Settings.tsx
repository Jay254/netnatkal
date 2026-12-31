import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, Building2, CalendarClock, Egg, HeartPulse, Smartphone, Tag, type LucideIcon } from "lucide-react";
import { COMPANY } from "@shared/brand";
import { businessSchema, countingModeSchema, priceSchema } from "@shared/schemas";
import { farmDay, formatDay, formatMoment, fromFarmInput, toFarmInput } from "@shared/time";
import { Choices, DateField, FormError, NumberField, Submit, TextField } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import { PageHeader } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { kes } from "./flock-types";

type Price = { perCrate: number; perLooseEgg: number; effectiveFrom: string };
type Prices = { current: Price | null; history: (Price & { id: string; setBy: string | null })[] };
type Business = { name: string; phone: string | null; location: string | null; kraPin: string | null; till: string | null; vetName: string | null; vetPhone: string | null };
type Mode = "whole_farm" | "per_group";
type Counting = { current: Mode; changes: { mode: Mode; fromDate: string; setBy: string | null }[] };
export type Activity = { events: { id: string; at: string; who: string | null; customer: boolean; action: string; description: string | null }[] };

const MODES: Record<Mode, string> = { whole_farm: "Whole farm together", per_group: "Each group separately" };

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
        <Section icon={Tag} title="The price" done={Boolean(perCrate && perLooseEgg)}>
          <NumberField required half label="One tray (30 eggs)" unit="KES" step={10} value={perCrate} onChange={setPerCrate} error={errorFor("perCrate")} />
          <NumberField required half label="One loose egg" unit="KES" value={perLooseEgg} onChange={setPerLooseEgg} error={errorFor("perLooseEgg")} />
        </Section>
        <Section icon={CalendarClock} title="When it starts" step="Start" done="auto">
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
      toast.success("Saved");
      onSaved();
    }
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <Section icon={Building2} title="The business" step="Business" done={Boolean(name && phone && location)}>
        <TextField required label="Business name" placeholder={`e.g. ${COMPANY}`} value={name} onChange={setName} error={errorFor("name")} />
        <TextField half label="Phone customers can call" type="tel" value={phone} onChange={setPhone} placeholder="0712 345 678" error={errorFor("phone")} />
        <TextField half label="Where the farm is" value={location} onChange={setLocation} placeholder="e.g. Chematich, near Kitale" error={errorFor("location")} />
      </Section>
      <Section icon={Smartphone} title="Tax and payment" done={Boolean(kraPin && till)}>
        <TextField half label="KRA PIN (optional)" placeholder="e.g. P051234567X" value={kraPin} onChange={setKraPin} autoCapitalize="characters" error={errorFor("kraPin")} />
        <TextField half label="M-Pesa Till number (optional)" placeholder="123456" inputMode="numeric" value={till} onChange={setTill} hint="Customers can already order online and pay at the farm: in cash, or by M-Pesa Send Money or Pochi la Biashara. Once this is filled in, they can also pay to the Till as they order." error={errorFor("till")} />
      </Section>
      <Section icon={HeartPulse} title="Your vet" step="Vet" done={Boolean(vetName && vetPhone)}>
        <TextField half label="Your vet (optional)" placeholder="e.g. The vet's name" value={vetName} onChange={setVetName} hint="Only staff see this. It puts a call button on the Health page." error={errorFor("vetName")} />
        <TextField half label="The vet's phone (optional)" placeholder="0712 345 678" type="tel" value={vetPhone} onChange={setVetPhone} error={errorFor("vetPhone")} />
      </Section>
      <FormError>{otherError("name", "phone", "location", "kraPin", "till", "vetName", "vetPhone")}</FormError>
      <Submit busy={busy}>Save details</Submit>
    </form>
  );
}

function CountingForm({ counting, onSaved }: { counting: Counting; onSaved: () => void }) {
  const [mode, setMode] = useState<Mode>(counting.current);
  const [fromDate, setFromDate] = useState(farmDay);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(countingModeSchema, { mode, fromDate }, (v) => farmApi.post("/settings/counting", v))) {
      toast.success("Saved");
      onSaved();
    }
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <Choices required label="How are eggs counted?" value={mode} onChange={setMode} options={[
        { value: "whole_farm", label: MODES.whole_farm, hint: "One number for all the eggs" },
        { value: "per_group", label: MODES.per_group, hint: "Shows how well each group lays" },
      ]} />
      <DateField required label="From which day?" min={farmDay()} value={fromDate} onChange={setFromDate} hint="Past days stay as they were counted." error={errorFor("fromDate")} />
      <FormError>{otherError("fromDate")}</FormError>
      <Submit busy={busy}>Save</Submit>
    </form>
  );
}

const Card = ({ title, icon: Icon, action, onAction, children }: { title: string; icon?: LucideIcon; action?: string; onAction?: () => void; children: ReactNode }) => (
  <section className="fa-card" aria-label={title}>
    <header className="fa-card-head">{Icon && <span className="fa-icon"><Icon size={21} aria-hidden="true" /></span>}<h2>{title}</h2></header>
    {children}
    {action && <div className="f-actions"><button type="button" className="f-btn" onClick={onAction}>{action}</button></div>}
  </section>
);

const NOT_SET = <span className="fa-missing">Not filled in yet</span>;
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-KE", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" });

/** The latest changes, one heading per day. */
export function ActivityList({ events }: Activity) {
  const days = [...new Set(events.map((e) => formatDay(e.at)))];
  return (
    <div className="fa-log" tabIndex={0} role="group" aria-label="Latest changes">
      {days.map((day) => (
        <section key={day}>
          <h3>{day}</h3>
          <ul>
            {events.filter((e) => formatDay(e.at) === day).map((e) => (
              <li key={e.id}><time>{timeOf(e.at)}</time><p><b>{e.who ?? "Server"}</b>{e.customer && " (customer)"} <span>{e.action}{e.description && `: ${e.description}`}</span></p></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Owner only. Shows how things are set; changing one opens its form. */
export default function Settings() {
  const prices = useLoad<Prices>(farmApi, "/settings/price");
  const business = useLoad<Business>(farmApi, "/settings/business");
  const counting = useLoad<Counting>(farmApi, "/settings/counting");
  const activity = useLoad<Activity>(farmApi, "/settings/activity");
  const [open, setOpen] = useState<"price" | "business" | "counting" | null>(null);
  // Read once when the page opened: only used to mark prices that hadn't started then.
  const [opened] = useState(() => Date.now());
  const close = () => setOpen(null);
  const saved = (reload: () => void) => () => {
    close();
    reload();
    void activity.reload();
  };
  return (
    <div className="fa">
      <PageHeader title="Settings" subtitle="Prices, how eggs are counted, and what customers see about the farm." />
      <div className="fa-grid">
        <div className="fa-col">
          <Card icon={Tag} title="Egg price" action={prices.data ? "Change price" : undefined} onAction={() => setOpen("price")}>
            <Loaded state={prices}>
              {({ current, history }) => (
                <>
                  {current ? (
                    <div className="fa-prices"><p><b>{kes(current.perCrate)}</b><span>a tray of 30</span></p><p><b>{kes(current.perLooseEgg)}</b><span>one egg</span></p></div>
                  ) : <p>{NOT_SET}</p>}
                  {history.length > 0 && (
                    <details className="fa-more">
                      <summary>Price history</summary>
                      <ul className="fa-rows">
                        {history.map((p) => (
                          <li key={p.id}><span>{formatMoment(p.effectiveFrom)}<small>{+new Date(p.effectiveFrom) > opened ? "Not started yet. " : ""}{p.setBy ? `Set by ${p.setBy}` : "Demo price"}</small></span><b>{kes(p.perCrate)}<small>{kes(p.perLooseEgg)} an egg</small></b></li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              )}
            </Loaded>
          </Card>
          <Card icon={Egg} title="Counting eggs" action={counting.data ? "Change how eggs are counted" : undefined} onAction={() => setOpen("counting")}>
            <Loaded state={counting}>
              {({ current, changes }) => (
                <>
                  <p className="fa-strong">{MODES[current]}</p>
                  {changes.length > 0 && <ul className="fa-rows">{changes.map((c) => <li key={c.fromDate}><span>{MODES[c.mode]}<small>From {formatDay(c.fromDate)}{c.setBy && `, set by ${c.setBy}`}</small></span></li>)}</ul>}
                </>
              )}
            </Loaded>
          </Card>
        </div>
        <div className="fa-col">
          <Card icon={Building2} title="Business details" action={business.data ? "Change details" : undefined} onAction={() => setOpen("business")}>
            <Loaded state={business}>
              {(d) => (
                <dl className="fa-facts">
                  <div><dt>Name</dt><dd>{d.name}</dd></div>
                  <div><dt>Phone</dt><dd>{d.phone ?? NOT_SET}</dd></div>
                  <div><dt>Location</dt><dd>{d.location ?? NOT_SET}</dd></div>
                  <div><dt>KRA PIN</dt><dd>{d.kraPin ?? NOT_SET}</dd></div>
                  <div><dt>M-Pesa Till</dt><dd>{d.till ?? <span className="fa-missing">Not filled in yet</span>}</dd></div>
                  <div><dt>Vet</dt><dd>{[d.vetName, d.vetPhone].filter(Boolean).join(", ") || NOT_SET}</dd></div>
                </dl>
              )}
            </Loaded>
          </Card>
          <Card title="Who did what"><Loaded state={activity}>{(d) => <ActivityList events={d.events} />}</Loaded><Link to="/farm/activity" className="fa-card-link">See everything <ArrowUpRight size={15} aria-hidden="true" /></Link></Card>
        </div>
      </div>
      {open === "price" && prices.data && <Sheet icon={Tag} title="Change the egg price" about="Sales already made keep the price they had." onClose={close}><PriceForm prices={prices.data} onSaved={saved(prices.reload)} /></Sheet>}
      {open === "business" && business.data && <Sheet icon={Building2} title="Business details" about="Customers see the name, phone and location." onClose={close}><BusinessForm business={business.data} onSaved={saved(business.reload)} /></Sheet>}
      {open === "counting" && counting.data && <Sheet icon={Egg} title="Counting eggs" onClose={close}><CountingForm counting={counting.data} onSaved={saved(counting.reload)} /></Sheet>}
    </div>
  );
}
