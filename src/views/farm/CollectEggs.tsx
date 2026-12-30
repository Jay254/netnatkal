import { useId, useState, type FormEvent } from "react";
import { AlertTriangle, Egg, UserRound } from "lucide-react";
import { collectionSchema } from "@shared/schemas";
import { formatEggs, modeOn } from "@shared/eggs";
import EggsField, { eggsTyped, NO_EGGS } from "@/components/form/EggsField";
import { Choices, FormError, NumberField, SelectField, Submit, Tick } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { NoteField, useWhen, WhenField } from "@/components/form/When";
import { useStaff } from "@/context/session";
import { reveal, useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import CageMap from "./CageMap";
import { holdText } from "./HeldEggs";
import type { EggsNow } from "./eggs-types";
import { cellsOf, count, type Flock } from "./flock-types";

/** The day's collection. Everything but the numbers has a sensible answer already. */
export default function CollectEggs({ eggs, flock, onClose, onSaved }: { eggs: EggsNow; flock: Flock; onClose: () => void; onSaved: () => void }) {
  const { user } = useStaff();
  const [id] = useState(uuid);
  const [good, setGood] = useState(NO_EGGS);
  const [broken, setBroken] = useState<number | null>(null);
  const [groupId, setGroupId] = useState("");
  const [placeId, setPlaceId] = useState("");
  const [apart, setApart] = useState(false);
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
  // A hen lays at most about one egg a day, so more eggs than laying hens is usually a slip of the finger.
  const soFar = today ? eggs.collections.reduce((n, c) => n + c.collection!.good + c.collection!.broken, 0) : 0;
  const tooMany = total !== null && eggs.layingBirds > 0 && soFar + total + (broken ?? 0) > eggs.layingBirds;
  const mustCheck = tooMany && checked !== total;
  const [warned, setWarned] = useState(false);

  // For the moment the form opened; the server decides for the time that is entered.
  const wearing = eggs.holds.filter((h) => (perGroup ? h.groupId === groupId : h.lays));
  const keptApart = !perGroup && wearing.length > 0 && wearing.every((h) => h.eggsApart);
  const isHeld = wearing.length > 0 && (!keptApart || apart);
  // Once a day. The server refuses a second one on any day; for today we can say it before they type. Two different rows of a group are fine.
  const already = today ? eggs.collections.filter(({ collection: c }) => c!.apart === (keptApart && apart) && (!perGroup || (c!.group === group?.name && !(placeId && c!.place)))) : [];

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (mustCheck) {
      setChecked(total);
      setWarned(true);
      return;
    }
    const entry = { id, good: total as number, broken: broken ?? 0, groupId: perGroup ? groupId : null, placeId: perGroup ? placeId : null, collectedById, note, happenedAt: when.moment(), apart: keptApart && apart };
    let held = false;
    if (await submit(collectionSchema, entry, async (v) => { held = (await farmApi.post<{ held: boolean }>("/eggs/collections", v)).data.held; })) {
      toast.success(held ? "Saved as held eggs. Don't sell them." : "Collection saved", `${formatEggs(total ?? 0)}${broken ? `, ${broken} broken` : ""}`);
      onSaved();
    }
  };

  return (
    <Sheet icon={Egg} title="Record collection" about={isHeld ? "Good eggs go to the held eggs, not into the store." : "Good eggs go into the store."} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={Egg} title="The eggs" done={total !== null && (!perGroup || Boolean(groupId))}>
          {perGroup && (
            <>
              <Choices required label="Which group laid them?" value={groupId || null} options={flock.groups.map((g) => ({ value: g.id, label: g.name }))} onChange={(v) => { setGroupId(v); setPlaceId(""); }} error={errorFor("groupId")} />
              {group && (askRow ? (
                <div className="f-field"><p className="f-label">Which row?</p><CageMap label="Which row?" cells={cellsOf(group, flock.places)} pick={{ name: mapName, value: placeId, onPick: setPlaceId, needsBirds: true }} /></div>
              ) : <button type="button" className="f-link" onClick={() => setAskRow(true)}>From one row only?</button>)}
            </>
          )}
          {keptApart && <Tick label={`These are the eggs of ${[...new Set(wearing.map((h) => h.group))].join(", ")}, kept apart`} checked={apart} onChange={setApart} error={errorFor("apart")} />}
          {wearing.length > 0 && (
            <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span>{isHeld ? <><b>Don&apos;t sell these eggs.</b> Keep them away from the store. </> : <><b>Some eggs must be kept apart.</b> Record them on their own. </>}{wearing.map(holdText).join(". ")}.</span></p>
          )}
          {already.length > 0 && (
            <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span><b>{perGroup ? `Today's eggs of ${group!.name}` : "Today's eggs"} are already recorded:</b> {already.map((c) => `${formatEggs(c.collection!.good)} by ${c.enteredBy}`).join(", ")}. Eggs are collected once a day. For another day, change the time below. If the entry is wrong, {user?.role === "worker" ? "ask the manager to cancel it" : "cancel it on the Eggs collection page"}, then record it again.</span></p>
          )}
          <EggsField required label="Good eggs" value={good} onChange={(v) => { setGood(v); setWarned(false); }} error={errorFor("good")} />
          <NumberField label="Broken eggs" hint="Broken while collecting. They aren't counted as good eggs." value={broken} onChange={setBroken} error={errorFor("broken")} />
        </Section>
        <Section icon={UserRound} title="Who and when" done="auto">
          {askWho ? (
            <SelectField label="Who collected them?" value={collectedById} onChange={setCollectedById} error={errorFor("collectedById")}>
              {eggs.collectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
          ) : <p className="fa-when"><span>Collected by <b>you</b></span><button type="button" className="f-link" onClick={() => setAskWho(true)}>Someone else</button></p>}
          <WhenField when={when} error={errorFor("happenedAt")} />
          <NoteField value={note} onChange={setNote} error={errorFor("note")} />
        </Section>
        <FormError>{otherError("good", "broken", "collectedById", "happenedAt", "note", ...(perGroup ? ["groupId"] : []))}</FormError>
        {warned && tooMany && <p className="fa-notice" role="alert" ref={reveal}><AlertTriangle size={20} aria-hidden="true" /> <span>That makes more eggs {today ? "today" : ""} than you have laying hens ({count(eggs.layingBirds)}). Check the number, then save again.</span></p>}
        <Submit busy={busy} off={already.length > 0}>{total ? `${warned && tooMany ? "Yes, save" : "Save"} ${formatEggs(total)}` : "Save"}</Submit>
      </form>
    </Sheet>
  );
}
