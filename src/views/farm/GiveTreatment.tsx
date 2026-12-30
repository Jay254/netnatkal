import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Phone, Pill, ShieldCheck } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { ageInDays, ageText, dueOf, warnings } from "@shared/health";
import { treatmentSchema } from "@shared/schemas";
import { farmDay, formatDay } from "@shared/time";
import { FormError, NumberField, SelectField, Submit, TextField, Tick } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { NoteField, useWhen, WhenField } from "@/components/form/When";
import { useStaff } from "@/context/session";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { count } from "./flock-types";
import { dueText, KIND, METHOD, withdrawalText, type HealthNow } from "./health-types";
import { dayLabel } from "./parts";
import { Photo, PhotoField } from "./Photo";

const CHECKS = ["product", "birds", "date", "dose"] as const;
type Saved = { held: number; gone: number };
export type Start = { productId?: string; batchId?: string; ruleId?: string };

/** "Check before you give it": the photo and the birds side by side, four checks, and only then the button. */
export default function GiveTreatment({ health, start, onClose, onSaved }: { health: HealthNow; start: Start; onClose: () => void; onSaved: () => void }) {
  const { user } = useStaff();
  const [id] = useState(uuid);
  const [productId, setProductId] = useState(start.productId ?? "");
  const [batchId, setBatchId] = useState(start.batchId ?? "");
  const [birds, setBirds] = useState<number | null>(null);
  const [expiresOn, setExpiresOn] = useState("");
  const [noExpiry, setNoExpiry] = useState(false);
  const [lotNumber, setLotNumber] = useState("");
  const [labelDays, setLabelDays] = useState<number | null>(null);
  const [eggsApart, setEggsApart] = useState(false);
  const [givenById, setGivenById] = useState(user?.id ?? "");
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [override, setOverride] = useState("");
  const [ticked, setTicked] = useState<string[]>([]);
  const [done, setDone] = useState<Saved | null>(null);
  const when = useWhen();
  const { busy, submit, errorFor, otherError } = useSubmit();

  const product = health.products.find((p) => p.id === productId);
  const batch = health.batches.find((b) => b.id === batchId);
  const inGroup = health.groups.find((g) => g.id === batch?.groupId)?.birds ?? 0;
  const given = health.treatments.filter((t) => !t.voided && t.productId === productId && t.batchId === batchId).map((t) => ({ ruleId: t.ruleId, day: farmDay(new Date(t.happenedAt)) }));
  const stops = product && batch && (expiresOn || noExpiry)
    ? warnings({ product: { ...product, approved: Boolean(product.approved) }, batch, given, day: when.day, expiresOn: expiresOn || null }) : [];
  const worker = user?.role === "worker";
  const choose = (set: (v: string) => void) => (v: string) => { set(v); setTicked([]); };
  const tick = (what: string) => (on: boolean) => setTicked((t) => (on ? [...t, what] : t.filter((x) => x !== what)));
  const ready = CHECKS.every((c) => ticked.includes(c));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    let saved: Saved = { held: 0, gone: 0 };
    const entry = {
      id, productId, batchId, ruleId: start.productId === productId && start.batchId === batchId ? start.ruleId ?? null : null, birds: birds as number, lotNumber, expiresOn: expiresOn || null,
      withdrawalDays: product?.withdrawalDays == null ? labelDays : null, eggsApart, givenById, photoId, note, override, happenedAt: when.moment(), checked: true as const,
    };
    if (await submit(treatmentSchema, entry, async (v) => { saved = (await farmApi.post<Saved>("/health/treatments", v)).data; })) setDone(saved);
  };

  if (done && product && batch) {
    const now = [...given, { ruleId: start.ruleId ?? null, day: when.day }];
    const next = product.approved ? product.rules.map((r) => dueOf(r, batch, now)).filter((d) => d.day && ["upcoming", "soon", "today"].includes(d.state)).sort((a, b) => a.day!.localeCompare(b.day!))[0] : undefined;
    const holds = product.withdrawalDays ?? labelDays;
    return (
      <Sheet icon={CheckCircle2} title="Saved" about={`${product.name} given to ${batch.name}`} onClose={onSaved}>
        <div className="f-form">
          {holds !== 0 && (
            <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span><b>Don&apos;t sell the eggs{eggsApart ? ` of ${batch.group}` : ""}{holds ? ` for ${holds} ${holds === 1 ? "day" : "days"}` : " until the owner enters the withdrawal days"}.</b> {eggsApart ? `Keep them apart from the rest.` : "New collections go to the held eggs, not into the store."}</span></p>
          )}
          {done.held > 0 && <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span>{formatEggs(done.held)} collected since then moved from the store to the held eggs. Take them out of the store.</span></p>}
          {done.gone > 0 && <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span><b>{formatEggs(done.gone)} collected since then already left the store.</b> Tell the owner now.</span></p>}
          {next && <p className="fa-note">Next dose: <b>{dayLabel(next.day!, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b> ({dueText(next, health.today).toLowerCase()}).</p>}
          <div className="f-save"><button type="button" className="f-btn f-btn-main" onClick={onSaved}>Done</button></div>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet icon={ShieldCheck} title="Check before you give it" about="Hold the real bottle next to this screen." onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        {!start.productId && (
          <SelectField required half label="What are you giving?" value={productId} onChange={choose(setProductId)} error={errorFor("productId")}>
            <option value="">Choose</option>
            {health.products.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}{p.approved ? "" : " (draft)"}</option>)}
          </SelectField>
        )}
        {!start.batchId && (
          <SelectField required half label="To which birds?" value={batchId} onChange={choose(setBatchId)} error={errorFor("batchId")}>
            <option value="">Choose</option>
            {health.batches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}, {b.group}</option>)}
          </SelectField>
        )}
        {product && batch && (
          <>
            <Section icon={Pill} title="The medicine and the birds" step="Medicine" done="auto">
              <section className="fh-check" aria-label="What and who">
                <Photo id={product.photoId} alt={`The packaging of ${product.name}`} large />
                <div><p><span>{KIND[product.kind]}</span><b>{product.name}</b></p><p><span>For</span><b>{batch.name}</b><small>{batch.group}{batch.hatchedOn && `, ${ageText(ageInDays(batch.hatchedOn, health.today))}`}</small></p></div>
              </section>
              {!product.approved && <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span><b>Draft: not checked by a vet.</b> Follow the label and your vet, not this page.</span></p>}
              <dl className="fa-facts">
                <div><dt>Dose</dt><dd>{product.dose ?? "See the label"}</dd></div>
                <div><dt>How</dt><dd>{product.method ? METHOD[product.method] : "See the label"}</dd></div>
                {product.precautions && <div><dt>Be careful</dt><dd>{product.precautions}</dd></div>}
                <div><dt>Eggs</dt><dd>{withdrawalText(product.withdrawalDays)}</dd></div>
              </dl>
              <p className="fa-note">If the label says something else, the label is right. Stop and call the vet.</p>
              {health.vet.phone && <a className="f-btn" href={`tel:${health.vet.phone}`}><Phone size={18} aria-hidden="true" /> Call {health.vet.name ?? "the vet"}</a>}

            </Section>
            <Section icon={ShieldCheck} title="Check the bottle" step="Check" done={ready && Boolean(expiresOn || noExpiry) && !(worker && stops.length > 0)}>
              {!noExpiry && <TextField required label="Expiry date on the bottle" type="date" value={expiresOn} onChange={(v) => { setExpiresOn(v); setTicked((t) => t.filter((x) => x !== "date")); }} hint="If it shows only a month, choose the last day of that month." error={errorFor("expiresOn")} />}
              {!expiresOn && <Tick label="I can't find an expiry date" checked={noExpiry} onChange={setNoExpiry} />}
              {stops.length > 0 && (
                <div className="fh-stop" role="alert">
                  <p><AlertTriangle size={22} aria-hidden="true" /> <b>{worker ? "Stop. Ask the owner or manager." : "Stop and look at this first."}</b></p>
                  <ul>{stops.map((s) => <li key={s}>{s}</li>)}</ul>
                </div>
              )}
              <fieldset className="f-field">
                <legend className="f-label">Four checks</legend>
                <Tick label={`The bottle is ${product.name}, the same as in the photo`} checked={ticked.includes("product")} onChange={tick("product")} />
                <Tick label={`These birds are ${batch.name}, in ${batch.group}`} checked={ticked.includes("birds")} onChange={tick("birds")} />
                <Tick label={expiresOn ? `The date on the bottle is ${dayLabel(expiresOn, { day: "numeric", month: "long", year: "numeric" })}` : "I looked for the expiry date"} checked={ticked.includes("date")} onChange={tick("date")} />
                <Tick label="The dose and the way of giving it match the label" checked={ticked.includes("dose")} onChange={tick("dose")} />
              </fieldset>

            </Section>
            <Section icon={ClipboardCheck} title="What was given" step="Record" done={birds !== null}>
              <NumberField required half label="How many birds got it?" value={birds} onChange={setBirds} hint={inGroup > 0 ? <button type="button" className="f-link" onClick={() => setBirds(inGroup)}>All {count(inGroup)} birds of {batch.group}</button> : undefined} error={errorFor("birds")} />
              <TextField half label="Batch number on the bottle (optional)" value={lotNumber} onChange={setLotNumber} autoCapitalize="characters" autoComplete="off" maxLength={60} hint="The maker's number, often marked LOT or B/N." error={errorFor("lotNumber")} />
              {product.withdrawalDays === null && (
                <NumberField label="Days the label says not to sell eggs" unit="days" value={labelDays} onChange={setLabelDays} hint="Enter 0 only if the label says so. Leave it empty if you don't know: then all eggs are held until the owner fills it in." error={errorFor("withdrawalDays")} />
              )}
              {(product.withdrawalDays ?? labelDays) !== 0 && <Tick label={`The eggs of ${batch.group} will be collected and kept apart. Without this, all eggs on the farm are held, unless each group is counted separately.`} checked={eggsApart} onChange={setEggsApart} />}
              <SelectField required label="Who gave it?" value={givenById} onChange={setGivenById} error={errorFor("givenById")}>{health.staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.id === user?.id ? " (you)" : ""}</option>)}</SelectField>
              <WhenField when={when} error={errorFor("happenedAt")} />
              <PhotoField label="Photo of the bottle (optional)" value={photoId} onChange={setPhotoId} error={errorFor("photoId")} />
              <NoteField value={note} onChange={setNote} error={errorFor("note")} />
            </Section>
            {!worker && (stops.length > 0 || errorFor("override")) && <TextField required label="Give it anyway? Say why" value={override} onChange={setOverride} maxLength={300} hint="Your name and reason stay in the record." />}
            <FormError>{errorFor("override") ?? otherError("productId", "batchId", "expiresOn", "birds", "lotNumber", "withdrawalDays", "givenById", "happenedAt", "photoId", "note")}</FormError>
            {ready && (expiresOn || noExpiry)
              ? !(worker && stops.length > 0) && <Submit busy={busy}>Mark as given</Submit>
              : <p className="fa-note" aria-live="polite">{expiresOn || noExpiry ? "Tick all four checks to go on." : "Enter the expiry date and tick all four checks to go on."}</p>}
          </>
        )}
      </form>
    </Sheet>
  );
}

export const heldUntil = (iso: string | null) => (iso ? `Eggs held until ${formatDay(iso)}` : "Eggs held until the withdrawal days are known");
