import { useId, useState, type FormEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { collectionSchema } from "@shared/schemas";
import { formatEggs, modeOn } from "@shared/eggs";
import { sessionAt } from "@shared/time";
import EggsField, { eggsTyped, NO_EGGS } from "@/components/form/EggsField";
import { Choices, FormError, NumberField, SelectField, Submit } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { NoteField, useWhen, WhenField } from "@/components/form/When";
import { useStaff } from "@/context/session";
import { reveal, useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import CageMap from "./CageMap";
import { SESSIONS, type EggsNow } from "./eggs-types";
import { cellsOf, count, type Flock } from "./flock-types";

/** One round of collecting. Everything but the numbers has a sensible answer already. */
export default function CollectEggs({ eggs, flock, onClose, onSaved }: { eggs: EggsNow; flock: Flock; onClose: () => void; onSaved: () => void }) {
  const { user } = useStaff();
  const [id] = useState(uuid);
  const [session, setSession] = useState(sessionAt);
  const [good, setGood] = useState(NO_EGGS);
  const [broken, setBroken] = useState<number | null>(null);
  const [groupId, setGroupId] = useState("");
  const [placeId, setPlaceId] = useState("");
  const [askRow, setAskRow] = useState(false);
  const [collectedById, setCollectedById] = useState(user?.id ?? "");
  const [askWho, setAskWho] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [checked, setChecked] = useState<number | null>(null);
  const when = useWhen();
  const mapName = useId();
  const { busy, submit, errorFor, otherError } = useSubmit();

  const perGroup = modeOn(when.day, eggs.modes) === "per_group";
  const group = flock.groups.find((g) => g.id === groupId);
  const total = eggsTyped(good);
  const today = when.day === eggs.day;
  const already = today ? eggs.collections.filter((c) => c.collection?.session === session && (!perGroup || c.collection.group === group?.name)) : [];
  // A hen lays at most about one egg a day, so more eggs than laying hens is usually a slip of the finger.
  const soFar = today ? eggs.collections.reduce((n, c) => n + c.collection!.good + c.collection!.broken, 0) : 0;
  const tooMany = total !== null && eggs.layingBirds > 0 && soFar + total + (broken ?? 0) > eggs.layingBirds;
  const mustCheck = tooMany && checked !== total;
  const [warned, setWarned] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (mustCheck) {
      setChecked(total);
      setWarned(true);
      return;
    }
    const entry = { id, session, good: total as number, broken: broken ?? 0, groupId: perGroup ? groupId : null, placeId: perGroup ? placeId : null, collectedById, note, happenedAt: when.moment() };
    if (await submit(collectionSchema, entry, (v) => farmApi.post("/eggs/collections", v))) {
      toast.success("Collection saved", `${formatEggs(total ?? 0)}${broken ? `, ${broken} broken` : ""}`);
      onSaved();
    }
  };

  return (
    <Sheet title="Record collection" onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Choices label="Which collection?" value={session} onChange={setSession} options={[{ value: "morning", label: "Morning" }, { value: "afternoon", label: "Afternoon" }]} />
        {already.length > 0 && (
          <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span>{SESSIONS[session]} eggs are already recorded: {already.map((c) => `${formatEggs(c.collection!.good)} by ${c.enteredBy}`).join(", ")}. Add only eggs that are not in there.</span></p>
        )}
        {perGroup && (
          <>
            <Choices label="Which group laid them?" value={groupId || null} options={flock.groups.map((g) => ({ value: g.id, label: g.name }))} onChange={(v) => { setGroupId(v); setPlaceId(""); }} error={errorFor("groupId")} />
            {group && (askRow ? (
              <div className="f-field"><p className="f-label">Which row?</p><CageMap label="Which row?" cells={cellsOf(group, flock.places)} pick={{ name: mapName, value: placeId, onPick: setPlaceId, needsBirds: true }} /></div>
            ) : <button type="button" className="f-link" onClick={() => setAskRow(true)}>From one row only?</button>)}
          </>
        )}
        <EggsField label="Good eggs" value={good} onChange={(v) => { setGood(v); setWarned(false); }} error={errorFor("good")} />
        <NumberField label="Broken eggs" hint="Broken while collecting. They don't go into the store." value={broken} onChange={setBroken} error={errorFor("broken")} />
        {askWho ? (
          <SelectField label="Who collected them?" value={collectedById} onChange={setCollectedById} error={errorFor("collectedById")}>
            {eggs.collectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        ) : <p className="fa-when"><span>Collected by <b>you</b></span><button type="button" className="f-link" onClick={() => setAskWho(true)}>Someone else</button></p>}
        <WhenField when={when} error={errorFor("happenedAt")} />
        <NoteField value={note} onChange={setNote} error={errorFor("note")} />
        <FormError>{otherError("good", "broken", "collectedById", "happenedAt", "note", ...(perGroup ? ["groupId"] : []))}</FormError>
        {warned && tooMany && <p className="fa-notice" role="alert" ref={reveal}><AlertTriangle size={20} aria-hidden="true" /> <span>That makes more eggs {today ? "today" : ""} than you have laying hens ({count(eggs.layingBirds)}). Check the number, then save again.</span></p>}
        <Submit busy={busy}>{total ? `${warned && tooMany ? "Yes, save" : "Save"} ${formatEggs(total)}` : "Save"}</Submit>
      </form>
    </Sheet>
  );
}
