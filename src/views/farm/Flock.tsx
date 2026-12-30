import { useEffect, useState, type FormEvent } from "react";
import { Bird, Egg, Feather, Layers, Pencil, PencilLine, Plus } from "lucide-react";
import { groupSchema, LAYING, newPlacesSchema } from "@shared/schemas";
import { Choices, FormError, NumberField, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { Demo, NotConfirmed } from "./Badges";
import CageMap from "./CageMap";
import GroupHistory from "./GroupHistory";
import RecordEvent from "./RecordEvent";
import { cellsOf, count, LAYING_LABELS, type Cell, type FarmPlace, type Flock as FlockData, type Group } from "./flock-types";

type Open = { sheet: "record"; group?: Group; placeId?: string } | { sheet: "group"; group?: Group } | { sheet: "history"; group: Group } | { sheet: "place" };

function GroupForm({ group, onClose, onSaved }: { group?: Group; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(group?.name ?? "");
  const [note, setNote] = useState(group?.note ?? "");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(groupSchema, { name, note }, (v) => (group ? farmApi.put(`/flock/groups/${group.id}`, v) : farmApi.post("/flock/groups", v)))) onSaved();
  };
  return (
    <Sheet icon={Layers} title={group ? "Edit group" : "Add a group"} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField required label="Name" value={name} onChange={setName} placeholder="e.g. Group A" error={errorFor("name")} />
        <TextField label="Note (optional)" placeholder="e.g. Bought together in March" value={note} onChange={setNote} error={errorFor("note")} />
        <FormError>{otherError("name", "note")}</FormError>
        <Submit busy={busy} about={name}>{group ? "Save" : "Add group"}</Submit>
      </form>
    </Sheet>
  );
}

function PlaceForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<"cage_row" | "floor_pen">("cage_row");
  const [house, setHouse] = useState("");
  const [sides, setSides] = useState<"one" | "both">("both");
  const [rows, setRows] = useState<number | null>(4);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const values = kind === "cage_row" ? { kind, house, sides, rows: rows as number } : { kind, house };
    if (await submit(newPlacesSchema, values, (v) => farmApi.post("/flock/places", v))) onSaved();
  };
  return (
    <Sheet icon={Plus} title="Add a place for birds" about="Cages or a floor pen." onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Choices required label="What kind?" value={kind} onChange={setKind} options={[{ value: "cage_row", label: "Cages", hint: "Rows one above the other" }, { value: "floor_pen", label: "Floor pen", hint: "Birds walk on the floor" }]} />
        <TextField required label="Name" value={house} onChange={setHouse} placeholder={kind === "cage_row" ? "e.g. Cage house 1" : "e.g. Back pen"} error={errorFor("house")} />
        {kind === "cage_row" && (
          <>
            <Choices required label="Do birds live on both sides?" value={sides} onChange={setSides} options={[{ value: "both", label: "Both sides" }, { value: "one", label: "One side" }]} />
            <NumberField required label="Rows on each side" hint="Row 1 is the top row." value={rows} onChange={setRows} min={1} error={errorFor("rows")} />
          </>
        )}
        <FormError>{otherError("house", "rows")}</FormError>
        <Submit busy={busy} about={house}>Add</Submit>
      </form>
    </Sheet>
  );
}

function Legend({ cells }: { cells: Cell[] }) {
  const birds = cells.filter((c) => c.birds > 0);
  return (
    <p className="cm-legend">
      {LAYING.filter((v) => birds.some((c) => c.laying === v)).map((v) => <span key={v}><i className={v}>{v === "laying" && <Egg size={12} aria-hidden="true" />}</i>{LAYING_LABELS[v]}</span>)}
    </p>
  );
}

function GroupCard({ group, places, manages, flash, open }: { group: Group; places: FarmPlace[]; manages: boolean; flash: string | null; open: (o: Open) => void }) {
  const cells = cellsOf(group, places);
  return (
    <section className="fa-card" id={group.id} aria-label={group.name}>
      <header className="fa-card-head">
        <span className="fa-icon status"><Bird size={22} aria-hidden="true" /></span>
        <h2>{group.name}</h2>
        {group.demo && <Demo />}
        {group.provisional && <NotConfirmed />}
      </header>
      <p className="fa-big">{count(group.birds)} <span>{group.birds === 1 ? "bird" : "birds"}{group.laying > 0 && `, ${count(group.laying)} laying`}</span></p>
      {cells.length > 0 && (
        <>
          <CageMap label={`Where ${group.name} lives`} cells={cells} flash={flash} onTap={(cell) => (manages || cell.birds > 0) && open({ sheet: "record", group, placeId: cell.id })} />
          <Legend cells={cells} />
        </>
      )}
      {group.note && <p className="fa-note">{group.note}</p>}
      <div className="f-actions">
        {manages && <button type="button" className="f-btn f-btn-main" onClick={() => open({ sheet: "record", group })}>Record</button>}
        <button type="button" className="f-btn" onClick={() => open({ sheet: "history", group })}>History</button>
        {manages && <button type="button" className="f-btn f-btn-icon" onClick={() => open({ sheet: "group", group })} aria-label={`Edit ${group.name}`}><Pencil size={20} aria-hidden="true" /></button>}
      </div>
    </section>
  );
}

function Places({ places, onAdd, onChanged }: { places: FarmPlace[]; onAdd: () => void; onChanged: () => void }) {
  const setActive = async (place: FarmPlace, active: boolean) => {
    try {
      await farmApi.put(`/flock/places/${place.id}`, { active });
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <section className="fa-card" aria-label="Places for birds">
      <header className="fa-card-head"><h2>Places for birds</h2></header>
      {places.length === 0 ? <p className="fa-note">Add the cages and pens where birds live.</p> : (
        <details className="fa-more">
          <summary>{places.filter((p) => p.active).length} places in use</summary>
          <ul className="fa-rows">
            {places.map((p) => (
              <li key={p.id} className={p.active ? "" : "off"}>
                <span>{p.name}{!p.active && <small>Hidden</small>}</span>
                <button type="button" className="f-link" onClick={() => void setActive(p, !p.active)} aria-label={`${p.active ? "Hide" : "Use again"}: ${p.name}`}>{p.active ? "Hide" : "Use again"}</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="f-actions"><button type="button" className="f-btn" onClick={onAdd}><Plus size={20} aria-hidden="true" /> Add a place</button></div>
    </section>
  );
}

const sum = (groups: Group[], what: "birds" | "laying") => groups.reduce((n, g) => n + g[what], 0);

/** Groups of birds, where they live, and what happened to them. */
export default function Flock() {
  const { user } = useStaff();
  const manages = user?.role !== "worker";
  const flock = useLoad<FlockData>(farmApi, "/flock");
  const [open, setOpen] = useState<Open | null>(null);
  // Links from the first page point at one group. It only exists once the flock has loaded.
  const loaded = Boolean(flock.data);
  useEffect(() => {
    if (loaded && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [loaded]);
  /** The place that just changed, to show where the entry landed. */
  const [flash, setFlash] = useState<string | null>(null);
  const close = () => setOpen(null);
  const saved = (placeId?: string) => {
    setFlash(placeId ?? null);
    close();
    void flock.reload();
  };

  return (
    <div className="fa">
      <PageHeader title="Flock" subtitle="Your groups, where they live and what happened to them. Tap a row to record something there." actions={flock.data && flock.data.groups.length > 0 && (manages
        ? <button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ sheet: "group" })}><Plus size={19} aria-hidden="true" /> Add a group</button>
        : <button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ sheet: "record" })}><Feather size={19} aria-hidden="true" /> Record dead birds</button>)} />
      <Loaded state={flock}>
        {(data) => (
          <>
            {data.groups.length > 0 && (
              <StatTiles cols={4}>
                <StatTile label="Birds" icon={Bird} tone="teal" value={count(sum(data.groups, "birds"))} hint="On the farm" />
                <StatTile label="Laying" icon={Egg} tone="gold" value={count(sum(data.groups, "laying"))} hint={`${count(sum(data.groups, "birds") - sum(data.groups, "laying"))} not laying`} />
                <StatTile label="Groups" icon={Layers} tone="green" value={data.groups.length} hint={`${data.places.filter((p) => p.active).length} places in use`} />
                <StatTile label="To confirm" icon={PencilLine} tone="navy" value={data.groups.filter((g) => g.provisional).length} hint="Groups nobody has counted" />
              </StatTiles>
            )}
            {data.groups.length === 0 && (
              <Blank icon={Bird} title="No birds yet" action={manages && <button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ sheet: "group" })}>Add the first group</button>}>
                {manages ? "Add the places where birds live, then a group, then record a head count." : "The owner or manager adds the groups."}
              </Blank>
            )}
            <div className="fa-grid">
              {data.groups.map((g) => <GroupCard key={g.id} group={g} places={data.places} manages={manages} flash={flash} open={setOpen} />)}
              {manages && <Places places={data.places} onAdd={() => setOpen({ sheet: "place" })} onChanged={() => void flock.reload()} />}
            </div>
            {open?.sheet === "record" && <RecordEvent flock={data} type={manages ? undefined : "death"} groupId={open.group?.id} placeId={open.placeId} onClose={close} onSaved={saved} />}
            {open?.sheet === "history" && <GroupHistory group={open.group} canCancel={manages} onClose={close} onChanged={() => void flock.reload()} />}
          </>
        )}
      </Loaded>
      {open?.sheet === "group" && <GroupForm group={open.group} onClose={close} onSaved={() => saved()} />}
      {open?.sheet === "place" && <PlaceForm onClose={close} onSaved={() => saved()} />}
    </div>
  );
}
