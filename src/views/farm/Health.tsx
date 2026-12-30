import { useState } from "react";
import { AlertTriangle, Bell, BellOff, CalendarClock, CheckCircle2, Layers, Phone, Pill, Plus, ShieldCheck, Syringe } from "lucide-react";
import { ageInDays, ageText } from "@shared/health";
import { dayStart, formatDay, formatMoment } from "@shared/time";
import { Blank, Loaded } from "@/components/form/States";
import { Card, PageHeader, Segmented, StatTile, StatTiles } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import CancelEntry from "./CancelEntry";
import GiveTreatment, { heldUntil, type Start } from "./GiveTreatment";
import { ApproveForm, BatchForm, ProductFacts, ProductForm, RemindersForm, WithdrawalForm } from "./HealthForms";
import HeldEggs from "./HeldEggs";
import { count } from "./flock-types";
import { dosesNow, dueText, KIND, METHOD, ruleText, type Batch, type DueDose, type HealthNow, type Product, type Treatment } from "./health-types";
import { dayLabel } from "./parts";
import { Photo } from "./Photo";

type Tab = "due" | "library" | "batches" | "given";
type Open =
  | { what: "give"; start: Start } | { what: "product"; product?: Product } | { what: "approve"; product: Product }
  | { what: "batch"; batch?: Batch } | { what: "reminders"; batch: Batch } | { what: "withdrawal"; treatment: Treatment };
type Show = (open: Open) => void;

const PILL = { overdue: "pill-red", today: "pill-gold", soon: "pill-amber", upcoming: "pill-gray" } as const;

function DoseRow({ d, health, show }: { d: DueDose; health: HealthNow; show: Show }) {
  const product = health.products.find((p) => p.id === d.productId)!;
  const batch = health.batches.find((b) => b.id === d.batchId)!;
  const late = d.state === "overdue";
  return (
    <li>
      <Photo id={product.photoId} alt="" />
      <div>
        <p className="fe-title"><b>{product.name}</b><span className={`pill ${PILL[d.state as keyof typeof PILL]}`}>{late && <AlertTriangle size={13} aria-hidden="true" />} {dueText(d, health.today)}</span></p>
        <p>{batch.name}, {batch.group}</p>
        <p className="fa-small">{dayLabel(d.day!, { weekday: "long", day: "numeric", month: "long" })}{d.note && `. ${d.note}`}</p>
        {d.state !== "upcoming" && <button type="button" className="f-btn" onClick={() => show({ what: "give", start: { productId: product.id, batchId: batch.id, ruleId: d.ruleId } })}>Check and give</button>}
      </div>
    </li>
  );
}

function DueTab({ health, show, manages, onChanged }: { health: HealthNow; show: Show; manages: boolean; onChanged: () => void }) {
  const now = dosesNow(health);
  const later = health.due.filter((d) => d.state === "upcoming");
  const noAge = [...new Set(health.due.filter((d) => d.state === "no_age").map((d) => d.batchId))].map((id) => health.batches.find((b) => b.id === id)!);
  const off = health.batches.filter((b) => b.active && !b.remindersFrom);
  const approved = health.products.some((p) => p.active && p.approved);
  return (
    <div className="fa-lead-grid">
      <div className="fa-col">
        <Card title="To give now" sub="Late, today, or in the next 7 days">
          {now.length ? <ol className="fe-entries fh-doses">{now.map((d) => <DoseRow key={d.ruleId + d.batchId} d={d} health={health} show={show} />)}</ol>
            : <p className="fa-note">{approved ? "Nothing is due in the next 7 days." : "Nothing can be due yet: no vaccine or medicine has been approved with your vet."}</p>}
        </Card>
        {later.length > 0 && <Card title="Later"><ol className="fe-entries fh-doses">{later.map((d) => <DoseRow key={d.ruleId + d.batchId} d={d} health={health} show={show} />)}</ol></Card>}
      </div>
      <div className="fa-col">
        <HeldEggs held={health.held} holds={health.holds} onChanged={onChanged} />
        {(noAge.length > 0 || off.length > 0 || health.batches.length === 0) && (
          <Card title="Reminders need this">
            <ul className="fa-rows">
              {health.batches.length === 0 && <li><span>No batches yet<small>A batch tells the app how old the birds are.</small></span>{manages && <button type="button" className="f-link" onClick={() => show({ what: "batch" })}>Add a batch</button>}</li>}
              {noAge.map((b) => <li key={b.id}><span>{b.name}<small>The hatch date is missing, so vaccines by age can&apos;t be planned.</small></span>{manages && <button type="button" className="f-link" onClick={() => show({ what: "batch", batch: b })}>Add it</button>}</li>)}
              {off.map((b) => <li key={`off-${b.id}`}><span>{b.name}<small>Reminders are off. Only the owner can turn them on.</small></span></li>)}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function Library({ health, show, role }: { health: HealthNow; show: Show; role: string }) {
  const manages = role !== "worker";
  const list = health.products.filter((p) => p.active || manages);
  if (!list.length) {
    return (
      <section className="fa-card">
        <Blank icon={Pill} title="The library is empty" action={manages ? <button type="button" className="f-btn f-btn-main" onClick={() => show({ what: "product" })}><Plus size={18} aria-hidden="true" /> Add the first one</button> : undefined}>
          Add only what the farm really buys. Take a photo of the packaging and copy the label. Nothing is filled in for you, because a wrong dose can kill birds.
        </Blank>
      </section>
    );
  }
  return (
    <ul className="st-items fh-library">
      {list.map((p) => (
        <li key={p.id} className={`fa-card${p.active ? "" : " off"}`}>
          <Photo id={p.photoId} alt={`The packaging of ${p.name}`} large />
          <div className="fa-card-head"><div><h2>{p.name}</h2><p className="fa-card-sub">{KIND[p.kind]}{p.protects && `: ${p.protects}`}</p></div>{!p.active && <span className="pill pill-gray">Not used now</span>}</div>
          {p.approved
            ? <p className="fh-status"><span className="pill pill-green"><ShieldCheck size={13} aria-hidden="true" /> Checked by a vet</span> <small>{p.approved.vetName}, {formatDay(dayStart(p.approved.vetDate))}</small></p>
            : <p className="fh-status"><span className="pill pill-amber"><AlertTriangle size={13} aria-hidden="true" /> Draft: not checked by a vet</span>{manages && p.missing.length > 0 && <small>Still missing: {p.missing.join(", ")}.</small>}</p>}
          {p.description && <p className="fa-note">{p.description}</p>}
          <details className="fa-more"><summary>Dose, eggs and storage</summary><ProductFacts product={p} /></details>
          <div className="f-actions">
            {p.active && <button type="button" className="f-btn" onClick={() => show({ what: "give", start: { productId: p.id } })}>Give it</button>}
            {manages && <button type="button" className="f-btn" onClick={() => show({ what: "product", product: p })}>Change</button>}
            {role === "owner" && !p.approved && p.missing.length === 0 && <button type="button" className="f-btn f-btn-main" onClick={() => show({ what: "approve", product: p })}>Approve</button>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Batches({ health, show, role }: { health: HealthNow; show: Show; role: string }) {
  if (!health.batches.length) return <section className="fa-card"><Blank icon={Layers} title="No batches yet">{role === "worker" ? "The owner or manager adds them." : "Add the birds that came together, with their hatch date."}</Blank></section>;
  return (
    <ul className="st-items">
      {health.batches.map((b) => (
        <li key={b.id} className={`fa-card${b.active ? "" : " off"}`}>
          <div className="fa-card-head"><span className="fa-icon"><Layers size={21} aria-hidden="true" /></span><div><h2>{b.name}</h2><p className="fa-card-sub">{b.group}</p></div>{!b.active && <span className="pill pill-gray">No longer here</span>}</div>
          <p className="fa-big">{b.hatchedOn ? ageText(ageInDays(b.hatchedOn, health.today)) : "Age not known"}</p>
          <dl className="fa-facts">
            <div><dt>Hatched</dt><dd>{b.hatchedOn ? `${b.hatchGuess ? "About " : ""}${formatDay(dayStart(b.hatchedOn))}` : <span className="fa-missing">Not filled in yet</span>}</dd></div>
            {b.arrivedOn && <div><dt>Came to the farm</dt><dd>{formatDay(dayStart(b.arrivedOn))}</dd></div>}
            {b.source && <div><dt>From</dt><dd>{b.source}</dd></div>}
            <div><dt>Reminders</dt><dd>{b.remindersFrom ? <><Bell size={15} aria-hidden="true" /> On from {formatDay(dayStart(b.remindersFrom))}</> : <><BellOff size={15} aria-hidden="true" /> Off</>}</dd></div>
          </dl>
          {b.note && <p className="fa-note">“{b.note}”</p>}
          {role !== "worker" && (
            <div className="f-actions">
              <button type="button" className="f-btn" onClick={() => show({ what: "batch", batch: b })}>Change</button>
              {role === "owner" && b.active && <button type="button" className="f-btn" onClick={() => show({ what: "reminders", batch: b })}>Reminders</button>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function GivenRow({ t, health, role, show, onChanged }: { t: Treatment; health: HealthNow; role: string; show: Show; onChanged: () => void }) {
  const holding = health.holds.some((h) => h.id === t.id);
  const rule = health.products.find((p) => p.id === t.productId)?.rules.find((r) => r.id === t.ruleId);
  return (
    <li className={t.voided ? "off" : ""}>
      <span className="fa-icon"><Syringe size={20} aria-hidden="true" /></span>
      <div>
        <p className="fe-title"><b>{t.product}</b><b>{count(t.birds)} birds</b></p>
        <p>{t.batch}, {t.group}{rule && `. ${ruleText(rule)}`}</p>
        <p>{[t.dose && `Dose: ${t.dose}`, t.method && METHOD[t.method], t.lotNumber && `Batch number ${t.lotNumber}`, t.expiresOn ? `Expires ${formatDay(dayStart(t.expiresOn))}` : "Expiry date not known"].filter(Boolean).join(". ")}</p>
        {t.overrideReason && <p>Given in spite of a warning: {t.overrideReason}</p>}
        {t.note && <p>“{t.note}”</p>}
        {holding && <p><span className="pill pill-amber"><AlertTriangle size={13} aria-hidden="true" /> {heldUntil(t.heldUntil)}</span></p>}
        {t.photoId && <details className="fa-more"><summary>See the photo</summary><Photo id={t.photoId} alt={`The ${t.product} that was given`} large /></details>}
        <p className="fa-small">{formatMoment(t.happenedAt)}. Given by {t.givenBy}{t.givenBy !== t.enteredBy && `, entered by ${t.enteredBy}`}</p>
        {t.voided ? <p className="fa-small"><b>Cancelled</b>{t.voided.by && ` by ${t.voided.by}`}: {t.voided.reason}</p> : (
          <>
            {role === "owner" && t.withdrawalDays === null && <button type="button" className="f-btn" onClick={() => show({ what: "withdrawal", treatment: t })}>Enter the withdrawal days</button>}
            {role !== "worker" && <CancelEntry url={`/health/treatments/${t.id}/void`} onDone={onChanged} />}
          </>
        )}
      </div>
    </li>
  );
}

/** Vaccines and medicines: what is due, what the farm uses, how old the birds are, and what was given. */
export default function Health() {
  const { user } = useStaff();
  const health = useLoad<HealthNow>(farmApi, "/health");
  const [tab, setTab] = useState<Tab>("due");
  const [open, setOpen] = useState<Open | null>(null);
  if (!user) return null;
  const manages = user.role !== "worker";
  const close = () => setOpen(null);
  const reload = () => void health.reload();
  const done = { onClose: close, onSaved: () => { close(); reload(); } };
  const h = health.data;
  return (
    <div className="fa">
      <PageHeader title="Health" subtitle="Vaccines and medicines: what is due, and what was given."
        actions={h && (
          <>
            {h.vet.phone && <a className="f-btn" href={`tel:${h.vet.phone}`}><Phone size={18} aria-hidden="true" /> Call {h.vet.name ?? "the vet"}</a>}
            {manages && tab === "library" && <button type="button" className="f-btn" onClick={() => setOpen({ what: "product" })}><Plus size={18} aria-hidden="true" /> Add to the library</button>}
            {manages && tab === "batches" && <button type="button" className="f-btn" onClick={() => setOpen({ what: "batch" })}><Plus size={18} aria-hidden="true" /> Add a batch</button>}
            {h.products.some((p) => p.active) && h.batches.some((b) => b.active) && <button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ what: "give", start: {} })}>Record what was given</button>}
          </>
        )} />
      <Loaded state={health}>
        {(now) => {
          const late = now.due.filter((d) => d.state === "overdue").length;
          const soon = dosesNow(now).length - late;
          const drafts = now.products.filter((p) => p.active && !p.approved).length;
          return (
            <>
              <StatTiles cols={3}>
                <StatTile label="Late" icon={late ? AlertTriangle : CheckCircle2} tone={late ? "red" : "green"} value={late} hint={late ? "Give these first" : "Nothing is late"} />
                <StatTile label="In the next 7 days" icon={CalendarClock} tone="gold" value={soon} />
                <StatTile label="Waiting for the vet" icon={ShieldCheck} tone="navy" value={drafts} hint={drafts ? "Drafts remind nobody" : "No drafts"} />
              </StatTiles>
              <div className="fa-range"><Segmented label="What to show" value={tab} onChange={setTab} options={[{ value: "due", label: "Due" }, { value: "library", label: "Medicines" }, { value: "batches", label: "Batches" }, { value: "given", label: "Given" }]} /></div>
              {tab === "due" && <DueTab health={now} show={setOpen} manages={manages} onChanged={reload} />}
              {tab === "library" && <Library health={now} show={setOpen} role={user.role} />}
              {tab === "batches" && <Batches health={now} show={setOpen} role={user.role} />}
              {tab === "given" && (
                <Card title="Given" sub="The latest 200">
                  {now.treatments.length ? <ol className="fe-entries">{now.treatments.map((t) => <GivenRow key={t.id} t={t} health={now} role={user.role} show={setOpen} onChanged={reload} />)}</ol> : <p className="fa-note">Nothing recorded yet.</p>}
                </Card>
              )}
              {open?.what === "give" && <GiveTreatment health={now} start={open.start} {...done} />}
              {open?.what === "product" && <ProductForm product={open.product} {...done} />}
              {open?.what === "approve" && <ApproveForm product={open.product} vet={now.vet} {...done} />}
              {open?.what === "batch" && <BatchForm health={now} batch={open.batch} {...done} />}
              {open?.what === "reminders" && <RemindersForm batch={open.batch} {...done} />}
              {open?.what === "withdrawal" && <WithdrawalForm treatment={open.treatment} {...done} />}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
