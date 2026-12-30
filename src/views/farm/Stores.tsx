import { useState, type FormEvent } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, CalendarClock, ClipboardCheck, Pencil, Plus, Trash2, Wheat, type LucideIcon } from "lucide-react";
import { ITEM_KINDS, itemMovementSchema, itemSchema, type ItemKind } from "@shared/schemas";
import type { z } from "zod";
import { Choices, FormError, NumberField, SelectField, Submit, TextField, Tick } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { NoteField, useWhen, WhenField } from "@/components/form/When";
import { Card, PageHeader, Segmented, StatTile, StatTiles } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { formatMoment } from "@shared/time";
import { Demo } from "./Badges";
import CancelEntry from "./CancelEntry";
import { amount, KINDS, type Item, type Move, type MoveType, type StoresNow } from "./stores-types";

const MOVES: Record<MoveType, { label: string; hint: string; ask: string; Icon: LucideIcon }> = {
  used: { label: "Used", hint: "Fed, given or packed", ask: "How much was used?", Icon: ArrowUpFromLine },
  wasted: { label: "Thrown away", hint: "Spoiled, spilled or lost", ask: "How much was lost?", Icon: Trash2 },
  received: { label: "Came in", hint: "Without an order", ask: "How much came in?", Icon: ArrowDownToLine },
  count: { label: "Counted", hint: "What is really there", ask: "How much is there?", Icon: ClipboardCheck },
};

export function MoveForm({ stores, item, onClose, onSaved }: { stores: StoresNow; item?: Item; onClose: () => void; onSaved: () => void }) {
  const { user } = useStaff();
  const [id] = useState(uuid);
  const [type, setType] = useState<MoveType>("used");
  const [itemId, setItemId] = useState(item?.id ?? "");
  const [n, setN] = useState<number | null>(null);
  const [groupId, setGroupId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const when = useWhen();
  const { busy, submit, errorFor, otherError, clear } = useSubmit();
  const chosen = stores.items.find((i) => i.id === itemId);
  const types = (user?.role === "worker" ? ["used", "wasted"] : ["used", "received", "wasted", "count"]) as MoveType[];
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const entry = { id, itemId, type, happenedAt: when.moment(), note, ...(type === "count" ? { counted: n } : { quantity: n }), ...(type === "used" && { groupId }) } as z.input<typeof itemMovementSchema>;
    if (await submit(itemMovementSchema, entry, (v) => farmApi.post("/stores/movements", v))) {
      toast.success("Saved", `${MOVES[type].label}: ${amount(n ?? 0, chosen?.unit ?? "")} ${chosen?.name ?? ""}`);
      onSaved();
    }
  };
  return (
    <Sheet icon={Boxes} title="Record supplies" about={chosen && `${chosen.name}: ${amount(chosen.stock, chosen.unit)} on record`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={Boxes} title="The supplies" step="Supplies" done={Boolean(itemId) && n !== null}>
          <Choices required label="What happened?" value={type} onChange={(t) => { setType(t); clear(); }} options={types.map((t) => ({ value: t, label: MOVES[t].label, hint: MOVES[t].hint }))} />
          <SelectField required half label="What?" value={itemId} onChange={setItemId} error={errorFor("itemId")}>
            <option value="">Choose</option>
            {stores.items.filter((i) => i.active).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
          </SelectField>
          <NumberField required half label={MOVES[type].ask} unit={chosen?.unit} value={n} onChange={setN} error={errorFor("quantity") ?? errorFor("counted")} />
        </Section>
        <Section icon={CalendarClock} title="Details" done={type !== "wasted" ? "auto" : Boolean(note?.trim())}>
          {type === "used" && stores.groups.length > 0 && <SelectField label="For which birds? (optional)" value={groupId} onChange={setGroupId}><option value="">The whole farm</option>{stores.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</SelectField>}
          {type === "wasted" ? <TextField required label="What happened to it?" value={note ?? ""} onChange={setNote} maxLength={300} error={errorFor("note")} /> : <NoteField value={note} onChange={setNote} error={errorFor("note")} />}
          <WhenField when={when} error={errorFor("happenedAt")} />
        </Section>
        <FormError>{otherError("itemId", "quantity", "counted", "note", "happenedAt")}</FormError>
        <Submit busy={busy} about={chosen?.name}>Save</Submit>
      </form>
    </Sheet>
  );
}

function ItemForm({ item, onClose, onSaved }: { item?: Item; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? "feed");
  const [unit, setUnit] = useState(item?.unit ?? "kg");
  const [lowAt, setLowAt] = useState(item?.lowAt ?? null);
  const [active, setActive] = useState(item?.active ?? true);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(itemSchema, { name, kind, unit, lowAt, active }, (v) => (item ? farmApi.put(`/stores/items/${item.id}`, v) : farmApi.post("/stores/items", v)))) {
      toast.success("Saved", name);
      onSaved();
    }
  };
  return (
    <Sheet icon={Boxes} title={item ? `Change ${item.name}` : "Add to the stores"} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField required label="Name" value={name} onChange={setName} placeholder="e.g. Layers mash" error={errorFor("name")} />
        <Choices label="What kind?" value={kind} onChange={setKind} options={ITEM_KINDS.map((k) => ({ value: k, label: KINDS[k].label }))} />
        <TextField required label="Counted in" hint="Whole numbers only, so choose something small: kg, trays, bottles." value={unit} onChange={setUnit} maxLength={20} error={errorFor("unit")} />
        <NumberField label="Warn when this much is left (optional)" unit={unit} value={lowAt} onChange={setLowAt} error={errorFor("lowAt")} />
        {item && <Tick label="We still use this" checked={active} onChange={setActive} />}
        <FormError>{otherError("name", "unit", "lowAt")}</FormError>
        <Submit busy={busy} about={name}>Save</Submit>
      </form>
    </Sheet>
  );
}

function MoveRow({ m, canCancel, onChanged }: { m: Move; canCancel: boolean; onChanged: () => void }) {
  const { Icon, label } = MOVES[m.type];
  return (
    <li className={m.voided ? "off" : ""}>
      <span className="fa-icon"><Icon size={20} aria-hidden="true" /></span>
      <div>
        <p className="fe-title"><b>{label}: {m.item}</b><b>{amount(Math.abs(m.quantity ?? m.counted ?? 0), m.unit)}</b></p>
        {(m.group || m.fromPurchase) && <p>{m.group ? `For ${m.group}` : "From an order"}</p>}
        {m.note && <p>“{m.note}”</p>}
        <p className="fa-small">{formatMoment(m.happenedAt)}, {m.enteredBy} {m.demo && <Demo />}</p>
        {m.voided ? <p className="fa-small"><b>Cancelled</b>{m.voided.by && ` by ${m.voided.by}`}: {m.voided.reason}</p> : canCancel && !m.fromPurchase && <CancelEntry url={`/stores/movements/${m.id}/void`} onDone={onChanged} />}
      </div>
    </li>
  );
}

/** Feed, medicine, trays and the rest: SmartPOS's inventory, for the farm. */
export default function Stores() {
  const { user } = useStaff();
  const manages = user?.role !== "worker";
  const stores = useLoad<StoresNow>(farmApi, "/stores");
  const [kind, setKind] = useState<ItemKind | "all">("all");
  const [open, setOpen] = useState<{ what: "move" | "item"; item?: Item } | null>(null);
  const saved = () => { setOpen(null); void stores.reload(); };
  return (
    <div className="fa">
      <PageHeader title="Stores" subtitle="Feed, medicine, trays and other supplies, and how long they last."
        actions={<>{manages && <button type="button" className="f-btn" onClick={() => setOpen({ what: "item" })}><Plus size={18} aria-hidden="true" /> Add to the list</button>}<button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ what: "move" })}>Record supplies</button></>} />
      <Loaded state={stores}>
        {(s) => {
          const items = s.items.filter((i) => (i.active || manages) && (kind === "all" || i.kind === kind));
          const low = s.items.filter((i) => i.low);
          const feed = s.items.filter((i) => i.active && i.kind === "feed" && i.daysLeft !== null).sort((a, b) => a.daysLeft! - b.daysLeft!)[0];
          return (
            <>
              <StatTiles cols={3}>
                <StatTile label="Running low" icon={AlertTriangle} tone={low.length ? "red" : "green"} value={low.length} hint={low.length ? low.map((i) => i.name).join(", ") : "Nothing"} />
                <StatTile label="Feed lasts about" icon={Wheat} tone="gold" value={feed ? `${feed.daysLeft} ${feed.daysLeft === 1 ? "day" : "days"}` : "-"} hint={feed ? `${feed.name}, at the last 7 days' use` : "Shows after a week of feed records"} />
                <StatTile label="In the list" icon={Boxes} tone="teal" value={s.items.filter((i) => i.active).length} />
              </StatTiles>
              <div className="fa-range"><Segmented label="Kind of supplies" value={kind} onChange={setKind} options={[{ value: "all", label: "All" }, ...ITEM_KINDS.map((k) => ({ value: k, label: KINDS[k].label }))]} /></div>
              {items.length === 0 ? <section className="fa-card"><Blank icon={Boxes} title="Nothing here yet">{manages ? "Add feed, medicine or trays to the list, then record what is there." : "The owner or manager adds supplies to the list."}</Blank></section> : (
                <ul className="st-items">
                  {items.map((i) => {
                    const { Icon, label } = KINDS[i.kind];
                    return (
                      <li key={i.id} className={`fa-card${i.active ? "" : " off"}`}>
                        <div className="fa-card-head"><span className="fa-icon"><Icon size={21} aria-hidden="true" /></span><div><h2>{i.name}</h2><p className="fa-card-sub">{label}</p></div>{i.low ? <span className="pill pill-red"><AlertTriangle size={13} aria-hidden="true" /> Low</span> : !i.active && <span className="pill pill-gray">Not used now</span>}{i.demo && <Demo />}</div>
                        <p className="fa-big">{i.stock.toLocaleString("en-KE")} <span>{i.unit}</span></p>
                        <p className="fa-note">{i.usedInWeek ? `${amount(i.usedInWeek, i.unit)} used in the last 7 days.` : "None used in the last 7 days."}{i.daysLeft !== null && ` About ${i.daysLeft} days left at that rate.`}</p>
                        {i.active || manages ? <div className="f-actions">{i.active && <button type="button" className="f-btn" onClick={() => setOpen({ what: "move", item: i })}>Record</button>}{manages && <button type="button" className="f-btn f-btn-icon" onClick={() => setOpen({ what: "item", item: i })} aria-label={`Change ${i.name}`}><Pencil size={18} aria-hidden="true" /></button>}</div> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
              <Card title="Latest entries" link={manages ? { to: "/farm/buying", label: "Orders to suppliers" } : undefined}>
                {s.latest.length === 0 ? <p className="fa-note">Nothing recorded yet.</p> : <ol className="fe-entries">{s.latest.map((m) => <MoveRow key={m.id} m={m} canCancel={manages} onChanged={() => void stores.reload()} />)}</ol>}
              </Card>
              {manages && <p className="fa-note">Goods you ordered are added when you receive them on the <Link to="/farm/buying" className="f-link">Buying</Link> page.</p>}
            </>
          );
        }}
      </Loaded>
      {open?.what === "move" && stores.data && <MoveForm stores={stores.data} item={open.item} onClose={() => setOpen(null)} onSaved={saved} />}
      {open?.what === "item" && <ItemForm item={open.item} onClose={() => setOpen(null)} onSaved={saved} />}
    </div>
  );
}
