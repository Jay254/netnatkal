import { useState, type FormEvent } from "react";
import { Bell, BookOpen, CalendarClock, HeartPulse, Layers, Pill, Plus, ShieldCheck, Trash2, Truck } from "lucide-react";
import { ageInDays, ageText } from "@shared/health";
import { approveProductSchema, batchSchema, GIVING_METHODS, productSchema, PRODUCT_KINDS, remindersSchema, setWithdrawalSchema, type GivingMethod, type ProductKind } from "@shared/schemas";
import { addDays, farmDay } from "@shared/time";
import { Choices, FormError, NumberField, SelectField, Submit, TextField, Tick } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { KIND, METHOD, ruleText, withdrawalText, type Batch, type HealthNow, type Product, type Treatment } from "./health-types";
import { Photo, PhotoField } from "./Photo";

type Done = { onClose: () => void; onSaved: () => void };
type RuleRow = { id: string | null; ageDays: number | null; repeatDays: number | null; note: string | null };

/** An entry of the library, copied from the real label. */
export function ProductForm({ product, onClose, onSaved }: { product?: Product } & Done) {
  const [name, setName] = useState(product?.name ?? "");
  const [kind, setKind] = useState<ProductKind>(product?.kind ?? "vaccine");
  const [photoId, setPhotoId] = useState(product?.photoId ?? null);
  const [text, setText] = useState({ description: product?.description ?? "", protects: product?.protects ?? "", dose: product?.dose ?? "", storage: product?.storage ?? "", precautions: product?.precautions ?? "", source: product?.source ?? "" });
  const [method, setMethod] = useState<GivingMethod | "">(product?.method ?? "");
  const [withdrawalDays, setWithdrawalDays] = useState(product?.withdrawalDays ?? null);
  const [rules, setRules] = useState<RuleRow[]>(product?.rules ?? []);
  const [active, setActive] = useState(product?.active ?? true);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const write = (field: keyof typeof text) => ({ value: text[field], onChange: (v: string) => setText((t) => ({ ...t, [field]: v })), error: errorFor(field) });
  const setRule = (i: number, change: Partial<RuleRow>) => setRules((all) => all.map((r, n) => (n === i ? { ...r, ...change } : r)));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(productSchema, { name, kind, photoId, ...text, method: method || null, withdrawalDays, rules, active }, (v) => (product ? farmApi.put(`/health/products/${product.id}`, v) : farmApi.post("/health/products", v)))) {
      toast.success("Saved as a draft", "Show it to your vet, then approve it.");
      onSaved();
    }
  };
  const shown = ["name", "photoId", "protects", "description", "dose", "storage", "precautions", "source", "withdrawalDays", ...rules.flatMap((_, i) => [`rules.${i}.ageDays`, `rules.${i}.repeatDays`, `rules.${i}.note`])];
  return (
    <Sheet icon={HeartPulse} title={product ? `Change ${product.name}` : "Add a vaccine or medicine"} about={product?.approved ? "After a change it is a draft again until your vet has checked it." : "Copy everything from the label or from your vet. Leave out what you don't know."} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={HeartPulse} title="What the label says" step="Label" done={Boolean(photoId && name.trim() && text.protects.trim())}>
          <PhotoField label="Photo of the packaging" hint="The real bottle or box you buy, with the name easy to read." value={photoId} onChange={setPhotoId} error={errorFor("photoId")} />
          <TextField required label="Name on the label" value={name} onChange={setName} maxLength={120} error={errorFor("name")} />
          <Choices required label="What is it?" value={kind} onChange={setKind} options={PRODUCT_KINDS.map((k) => ({ value: k, label: KIND[k] }))} />
          <TextField label={kind === "vaccine" ? "What does it protect against?" : "What does it treat?"} maxLength={200} {...write("protects")} />
          <TextField label="Short description (optional)" maxLength={300} {...write("description")} />
        </Section>
        <Section icon={Pill} title="Giving it" step="Dose" done={Boolean(method && text.dose.trim()) && withdrawalDays !== null}>
          <SelectField half label="How is it given?" value={method} onChange={(v) => setMethod(v as GivingMethod | "")} error={errorFor("method")}><option value="">Not filled in yet</option>{GIVING_METHODS.map((m) => <option key={m} value={m}>{METHOD[m]}</option>)}</SelectField>
          <TextField half label="Dose" maxLength={300} {...write("dose")} />
          <NumberField label="Egg withdrawal period" unit="days" value={withdrawalDays} onChange={setWithdrawalDays} hint="How long eggs can't be sold. Enter 0 only if the label says so. Leave it empty if you don't know." error={errorFor("withdrawalDays")} />
          <TextField half label="How to store it" maxLength={300} {...write("storage")} />
          <TextField half label="Precautions" maxLength={500} {...write("precautions")} />
        </Section>
        <Section icon={BookOpen} title="Where this comes from" step="Source" done={Boolean(text.source.trim())}>
          <TextField label="Where does this information come from?" maxLength={300} hint="For example the product label, or the name of your vet and the date." {...write("source")} />
        </Section>
        <Section icon={CalendarClock} title="When it is given" step="When" done={kind === "medicine" || (rules.length > 0 && rules.every((r) => r.ageDays !== null || r.repeatDays !== null))}>
          <fieldset className="f-field">
            {rules.length === 0 && <p className="f-hint">No schedule: it is given only when needed, and nobody is reminded.</p>}
            {rules.map((r, i) => (
              <div key={i} className="f-form f-inset">
                <NumberField half label="At this age" unit="days" value={r.ageDays} onChange={(ageDays) => setRule(i, { ageDays })} hint={r.ageDays !== null && r.ageDays >= 7 ? `${Math.floor(r.ageDays / 7)} weeks${r.ageDays % 7 ? ` and ${r.ageDays % 7} days` : ""}` : "Leave empty if age doesn't matter."} error={errorFor(`rules.${i}.ageDays`)} />
                <NumberField half label="Then again every" unit="days" value={r.repeatDays} onChange={(repeatDays) => setRule(i, { repeatDays })} hint="Leave empty if it is given once." error={errorFor(`rules.${i}.repeatDays`)} />
                <TextField label="Note (optional)" value={r.note ?? ""} onChange={(note) => setRule(i, { note })} maxLength={120} error={errorFor(`rules.${i}.note`)} />
                <button type="button" className="f-link" onClick={() => setRules((all) => all.filter((_, n) => n !== i))}><Trash2 size={17} aria-hidden="true" /> Remove this time</button>
              </div>
            ))}
            <button type="button" className="f-btn" onClick={() => setRules((all) => [...all, { id: null, ageDays: null, repeatDays: null, note: null }])}><Plus size={18} aria-hidden="true" /> Add a time</button>
          </fieldset>
          {product && <Tick label="We still use this" checked={active} onChange={setActive} />}
        </Section>
        <FormError>{otherError(...shown)}</FormError>
        <Submit busy={busy} about={name}>Save as a draft</Submit>
      </form>
    </Sheet>
  );
}

/** Everything in the entry, the way the vet has to see it. */
export function ProductFacts({ product: p }: { product: Product }) {
  const rows: [string, string | null][] = [[p.kind === "vaccine" ? "Protects against" : "Treats", p.protects], ["How", p.method && METHOD[p.method]], ["Dose", p.dose], ["Eggs", withdrawalText(p.withdrawalDays)], ["Storage", p.storage], ["Precautions", p.precautions],
    ["When", p.rules.length ? p.rules.map((r) => `${ruleText(r)}${r.note ? ` (${r.note})` : ""}`).join(". ") : "Only when needed"], ["Source", p.source]];
  return <dl className="fa-facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? <span className="fa-missing">Not filled in yet</span>}</dd></div>)}</dl>;
}

export function ApproveForm({ product, vet, onClose, onSaved }: { product: Product; vet: HealthNow["vet"] } & Done) {
  const [vetName, setVetName] = useState(vet.name ?? "");
  const [vetDate, setVetDate] = useState("");
  const [sure, setSure] = useState(false);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(approveProductSchema, { vetName, vetDate }, (v) => farmApi.post(`/health/products/${product.id}/approve`, v))) {
      toast.success("Approved", `${product.name} can now drive reminders.`);
      onSaved();
    }
  };
  return (
    <Sheet icon={ShieldCheck} title={`Approve ${product.name}`} about="Only after your vet has read all of this." onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Photo id={product.photoId} alt={`The packaging of ${product.name}`} large />
        <ProductFacts product={product} />
        <TextField required half label="Which vet checked it?" value={vetName} onChange={setVetName} error={errorFor("vetName")} />
        <TextField required half label="On which day?" type="date" max={farmDay()} value={vetDate} onChange={setVetDate} error={errorFor("vetDate")} />
        <Tick label="The vet checked the dose, the times and the egg withdrawal period against the label" checked={sure} onChange={setSure} />
        <FormError>{otherError("vetName", "vetDate")}</FormError>
        {sure ? <Submit busy={busy}>Approve</Submit> : <p className="fa-note">Tick the box to go on.</p>}
      </form>
    </Sheet>
  );
}

export function BatchForm({ health, batch, onClose, onSaved }: { health: HealthNow; batch?: Batch } & Done) {
  const [groupId, setGroupId] = useState(batch?.groupId ?? (health.groups.length === 1 ? health.groups[0].id : ""));
  const [name, setName] = useState(batch?.name ?? "");
  const [hatchedOn, setHatchedOn] = useState(batch?.hatchedOn ?? "");
  const [hatchGuess, setHatchGuess] = useState(batch?.hatchGuess ?? false);
  const [weeks, setWeeks] = useState<number | null>(null);
  const [arrivedOn, setArrivedOn] = useState(batch?.arrivedOn ?? "");
  const [source, setSource] = useState(batch?.source ?? "");
  const [note, setNote] = useState(batch?.note ?? "");
  const [active, setActive] = useState(batch?.active ?? true);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const entry = { groupId, name, hatchedOn: hatchedOn || null, hatchGuess: Boolean(hatchedOn) && hatchGuess, arrivedOn: arrivedOn || null, source, note, active };
    if (await submit(batchSchema, entry, (v) => (batch ? farmApi.put(`/health/batches/${batch.id}`, v) : farmApi.post("/health/batches", v)))) {
      toast.success("Batch saved", name);
      onSaved();
    }
  };
  return (
    <Sheet icon={Layers} title={batch ? `Change ${batch.name}` : "Add a batch"} about="Birds of the same age that came together." onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={Layers} title="The birds" step="Birds" done={Boolean(groupId && name.trim())}>
          <SelectField required half label="Which group are they in?" value={groupId} onChange={setGroupId} error={errorFor("groupId")}>
            <option value="">Choose</option>
            {health.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </SelectField>
          <TextField required half label="Name of the batch" value={name} onChange={setName} placeholder="e.g. Pullets, March 2026" maxLength={60} error={errorFor("name")} />
        </Section>
        <Section icon={CalendarClock} title="How old they are" step="Age" done={Boolean(hatchedOn)}>
          <TextField half label="Hatch date" type="date" max={farmDay()} value={hatchedOn} onChange={(v) => { setHatchedOn(v); setWeeks(null); setHatchGuess(false); }} hint={hatchedOn ? ageText(ageInDays(hatchedOn)) : "Ask whoever sold you the birds. Vaccines by age need it."} error={errorFor("hatchedOn")} />
          <NumberField half label="Or their age now" unit="weeks" value={weeks} onChange={(w) => { setWeeks(w); setHatchedOn(w === null ? "" : addDays(farmDay(), -7 * Math.min(w, 520))); setHatchGuess(w !== null); }} hint="Fills in a hatch date that is about right." />
          {hatchedOn && <Tick label="The hatch date is a guess" checked={hatchGuess} onChange={setHatchGuess} />}
        </Section>
        <Section icon={Truck} title="Where they came from" step="Origin" done={Boolean(arrivedOn && source.trim())}>
          <TextField half label="Came to the farm on (optional)" type="date" max={farmDay()} value={arrivedOn} onChange={setArrivedOn} error={errorFor("arrivedOn")} />
          <TextField half label="Where from? (optional)" placeholder="e.g. Name of the hatchery" value={source} onChange={setSource} maxLength={120} error={errorFor("source")} />
          <TextField label="Note (optional)" value={note} onChange={setNote} maxLength={300} error={errorFor("note")} />
          {batch && <Tick label="These birds are still on the farm" checked={active} onChange={setActive} />}
        </Section>
        <FormError>{otherError("groupId", "name", "hatchedOn", "arrivedOn", "source", "note")}</FormError>
        <Submit busy={busy} about={name}>Save batch</Submit>
      </form>
    </Sheet>
  );
}

export function RemindersForm({ batch, onClose, onSaved }: { batch: Batch } & Done) {
  const [on, setOn] = useState<"on" | "off">(batch.remindersFrom ? "on" : "off");
  const [from, setFrom] = useState(batch.remindersFrom ?? farmDay());
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(remindersSchema, { from: on === "on" ? from : null }, (v) => farmApi.put(`/health/batches/${batch.id}/reminders`, v))) {
      toast.success(on === "on" ? "Reminders are on" : "Reminders are off", batch.name);
      onSaved();
    }
  };
  return (
    <Sheet icon={Bell} title={`Reminders for ${batch.name}`} about="They come from approved vaccines and medicines only." onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Choices required label="Remind everyone in the app?" value={on} onChange={setOn} options={[{ value: "on", label: "Yes", hint: "From 7 days before, and every day while late" }, { value: "off", label: "No" }]} />
        {on === "on" && <TextField required label="Starting from" type="date" value={from} onChange={setFrom} hint="Single doses that were due before this day are not asked for. Repeated ones start on it." error={errorFor("from")} />}
        <FormError>{otherError("from")}</FormError>
        <Submit busy={busy}>Save</Submit>
      </form>
    </Sheet>
  );
}

export function WithdrawalForm({ treatment, onClose, onSaved }: { treatment: Treatment } & Done) {
  const [days, setDays] = useState<number | null>(null);
  const [source, setSource] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(setWithdrawalSchema, { days: days as number, source }, (v) => farmApi.post(`/health/treatments/${treatment.id}/withdrawal`, v))) {
      toast.success("Saved");
      onSaved();
    }
  };
  return (
    <Sheet icon={ShieldCheck} title="How long can't eggs be sold?" about={`${treatment.product}, given to ${treatment.batch}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <NumberField required label="Egg withdrawal period" unit="days" value={days} onChange={setDays} hint="From the label or your vet. Enter 0 only if they say so. This can't be changed afterwards." error={errorFor("days")} />
        <TextField required label="Who or what says so?" value={source} onChange={setSource} maxLength={300} error={errorFor("source")} />
        <p className="fa-note">Eggs already held stay held until you decide about them on the Eggs collection page.</p>
        <FormError>{otherError("days", "source")}</FormError>
        <Submit busy={busy}>Save</Submit>
      </form>
    </Sheet>
  );
}
