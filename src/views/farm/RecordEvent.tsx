import { useId, useState, type FormEvent } from "react";
import { AlertCircle, ArrowLeftRight, CalendarClock, ClipboardCheck, Egg, Feather, MapPin, PackageMinus, Truck, type LucideIcon } from "lucide-react";
import { flockEventSchema, LAYING, type FlockEventInput, type LayingStatus } from "@shared/schemas";
import { Choices, FormError, NumberField, SelectField, Submit, Tick } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { NoteField, useWhen, WhenField } from "@/components/form/When";
import { uuid } from "@/lib/uuid";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import CageMap from "./CageMap";
import { birds as birdWords, cellsOf, count, LAYING_LABELS, type Cell, type EventType, type Flock } from "./flock-types";

const TYPES: Record<EventType, { label: string; hint: string; title: string; ask: string; save: (n: string) => string; Icon: LucideIcon }> = {
  death: { label: "Birds died", hint: "Found dead", title: "Record dead birds", ask: "How many died?", save: (n) => `Save: ${n} died`, Icon: Feather },
  count: { label: "Head count", hint: "You counted them", title: "Head count", ask: "How many are there now?", save: (n) => `Save: ${n} counted`, Icon: ClipboardCheck },
  move: { label: "Birds moved", hint: "To another place", title: "Birds moved", ask: "How many moved?", save: (n) => `Save: ${n} moved`, Icon: ArrowLeftRight },
  status: { label: "Laying changed", hint: "Started or stopped", title: "Laying changed", ask: "", save: () => "Save", Icon: Egg },
  arrival: { label: "Birds arrived", hint: "New on the farm", title: "Birds arrived", ask: "How many arrived?", save: (n) => `Save: ${n} arrived`, Icon: Truck },
  cull: { label: "Birds taken out", hint: "Sold, eaten or culled", title: "Birds taken out", ask: "How many were taken out?", save: (n) => `Save: ${n} taken out`, Icon: PackageMinus },
};
const ORDER = Object.keys(TYPES) as EventType[];

type Props = {
  flock: Flock;
  type?: EventType;
  groupId?: string;
  /** The place that was tapped on the drawing. */
  placeId?: string;
  onClose: () => void;
  onSaved: (placeId: string) => void;
};

/** Records one thing that happened to the birds, one question at a time. Workers get only `type="death"`. */
export default function RecordEvent({ flock, type: fixedType, groupId: startGroup, placeId: startPlace, onClose, onSaved }: Props) {
  // Made once per entry: if the reply gets lost and the person taps Save again, it is still saved once.
  const [id] = useState(uuid);
  const [type, setType] = useState<EventType | null>(fixedType ?? null);
  const [groupId, setGroupId] = useState(startGroup ?? (flock.groups.length === 1 ? flock.groups[0].id : ""));
  const [placeId, setPlaceId] = useState(startPlace ?? "");
  const [elsewhere, setElsewhere] = useState(false);
  const [toPlaceId, setToPlaceId] = useState("");
  const [birds, setBirds] = useState<number | null>(null);
  const [provisional, setProvisional] = useState(false);
  const [laying, setLaying] = useState<LayingStatus | null>(null);
  const when = useWhen();
  const [note, setNote] = useState<string | null>(null);
  const { busy, submit, errorFor, otherError, clear } = useSubmit();
  const mapName = useId();

  const group = flock.groups.find((g) => g.id === groupId);
  const cells: Cell[] = group ? cellsOf(group, flock.places) : [];
  const place = cells.find((c) => c.id === placeId);
  const usable = flock.places.filter((p) => p.active);
  const anywhere = type === "count" || type === "arrival";
  const here = place?.birds ?? 0;
  const takesAway = type === "death" || type === "move" || type === "cull";
  const about = type && TYPES[type];

  const pickGroup = (next: string) => {
    setGroupId(next);
    setPlaceId("");
    setElsewhere(false);
  };
  const pickType = (next: EventType | null) => {
    setType(next);
    clear();
    const needsBirds = next !== "count" && next !== "arrival";
    if (needsBirds && here === 0) setPlaceId("");
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!type) return;
    const entry = {
      id, type, groupId, placeId, note, happenedAt: when.moment(),
      ...(type === "status" ? { laying } : { birds }),
      ...(type === "count" && { provisional }),
      ...(type === "move" && { toPlaceId }),
    } as FlockEventInput;
    if (await submit(flockEventSchema, entry, (values) => farmApi.post("/flock/events", values))) {
      toast.success("Saved", place && birds !== null ? `${birdWords(birds)}, ${place.name}` : undefined);
      onSaved(placeId);
    }
  };

  if (!type || !about) {
    return (
      <Sheet title={place ? place.name : group ? `${group.name}: what happened?` : "What happened?"} onClose={onClose}>
        {place && <p className="fa-lead">{birdWords(here)} here{place.laying && here > 0 ? `, ${LAYING_LABELS[place.laying].toLowerCase()}` : ""}. What happened?</p>}
        <div className="fa-tiles">
          {ORDER.map((t) => {
            const { Icon, label, hint } = TYPES[t];
            return (
              <button key={t} type="button" className="fa-tile" onClick={() => pickType(t)}>
                <span className={`fa-icon ${t}`}><Icon size={24} aria-hidden="true" /></span><b>{label}</b><small>{hint}</small>
              </button>
            );
          })}
        </div>
      </Sheet>
    );
  }

  const map = cells.length > 0 && !elsewhere;
  return (
    <Sheet icon={about.Icon} title={about.title} onClose={onClose} onBack={fixedType ? undefined : () => pickType(null)}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={MapPin} title="Which birds" done={Boolean(groupId && placeId) && (type !== "move" || Boolean(toPlaceId))}>
          {!startGroup && flock.groups.length > 1 && (flock.groups.length > 6 ? (
            <SelectField required label="Which group?" value={groupId} onChange={pickGroup} error={errorFor("groupId")}>
              <option value="">Choose a group</option>
              {flock.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </SelectField>
          ) : (
            <Choices required label="Which group?" value={groupId || null} options={flock.groups.map((g) => ({ value: g.id, label: g.name, hint: birdWords(g.birds) }))} onChange={pickGroup} error={errorFor("groupId")} />
          ))}

          {group && !anywhere && group.birds === 0 && <FormError>This group has no birds recorded yet. Record a head count first.</FormError>}
          {group && anywhere && usable.length === 0 && <FormError>Add a place for birds first.</FormError>}
          {group && map && (
            <div className="f-field">
              <p className="f-label">{type === "move" ? "Moved from where?" : "Where?"}</p>
              <CageMap label="Where?" cells={cells} pick={{ name: mapName, value: placeId, onPick: setPlaceId, needsBirds: !anywhere }} />
              {errorFor("placeId") && <p className="f-error"><AlertCircle size={16} aria-hidden="true" /> {errorFor("placeId")}</p>}
              {anywhere && usable.length > cells.length && <button type="button" className="f-link" onClick={() => { setElsewhere(true); setPlaceId(""); }}>Somewhere else</button>}
            </div>
          )}
          {group && !map && anywhere && usable.length > 0 && (
            <SelectField required label="Where?" value={placeId} onChange={setPlaceId} error={errorFor("placeId")}>
              <option value="">Choose a place</option>
              {usable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SelectField>
          )}
          {type === "move" && (
            <SelectField required label="Moved to where?" value={toPlaceId} onChange={setToPlaceId} error={errorFor("toPlaceId")}>
              <option value="">Choose a place</option>
              {usable.filter((p) => p.id !== placeId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SelectField>
          )}

        </Section>
        <Section icon={about.Icon} title="What happened" done={type === "status" ? Boolean(laying) : birds !== null}>
          {type === "status"
            ? <Choices required label="Are they laying?" value={laying} options={LAYING.map((v) => ({ value: v, label: LAYING_LABELS[v] }))} onChange={setLaying} error={errorFor("laying")} />
            : (
              <NumberField required label={about.ask} value={birds} onChange={setBirds} error={errorFor("birds")}
                hint={takesAway && place && birds !== null && birds <= here ? `${count(here)} here now. ${count(here - birds)} left after this.` : type === "count" && place && birds !== null && here > 0 ? `The record says ${count(here)}.` : undefined}
              />
            )}
          {type === "count" && <Tick label="This is an estimate. We will count properly later." checked={provisional} onChange={setProvisional} />}

        </Section>
        <Section icon={CalendarClock} title="When" done="auto">
          <WhenField when={when} error={errorFor("happenedAt")} />
          <NoteField value={note} onChange={setNote} error={errorFor("note")} />
        </Section>
        <FormError>{otherError(...(startGroup ? [] : ["groupId"]), "placeId", "toPlaceId", "birds", "laying", "happenedAt", "note")}</FormError>
        <Submit busy={busy}>{birds ? about.save(count(birds)) : "Save"}</Submit>
      </form>
    </Sheet>
  );
}
