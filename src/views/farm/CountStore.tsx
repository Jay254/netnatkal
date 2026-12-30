import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Scale } from "lucide-react";
import { storeCountSchema } from "@shared/schemas";
import { formatEggs } from "@shared/eggs";
import EggsField, { eggsTyped, NO_EGGS } from "@/components/form/EggsField";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { useWhen, WhenField } from "@/components/form/When";
import { reveal, useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import type { EggsNow } from "./eggs-types";

/** What is really in the store. The record's own figure appears only after counting, so nobody copies it. */
export default function CountStore({ eggs, onClose, onSaved }: { eggs: EggsNow; onClose: () => void; onSaved: () => void }) {
  const [id] = useState(uuid);
  const [counted, setCounted] = useState(NO_EGGS);
  const [compare, setCompare] = useState(false);
  const [note, setNote] = useState("");
  const when = useWhen();
  const { busy, submit, errorFor, otherError } = useSubmit();
  const total = eggsTyped(counted);
  const first = !eggs.lastCount;
  // For a count in the past the server compares with the record of that moment.
  const difference = total !== null && !when.earlier ? total - eggs.stock : null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (total !== null && !first && !compare && !when.earlier) return setCompare(true);
    if (await submit(storeCountSchema, { id, counted: total as number, note, happenedAt: when.moment() }, (v) => farmApi.post("/eggs/counts", v))) {
      toast.success("Store counted", formatEggs(total ?? 0));
      onSaved();
    }
  };

  return (
    <Sheet icon={ClipboardCheck} title="Count the store" about="Count first, then compare with the record." onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        {first && <p className="fa-lead">This first count is where your egg record starts. Count every good egg in the store.</p>}
        {eggs.held > 0 && <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span>Don&apos;t count the {formatEggs(eggs.held)} that are held because of a medicine.</span></p>}
        <EggsField required label="Good eggs in the store" value={counted} onChange={(v) => { setCounted(v); setCompare(false); }} error={errorFor("counted")} />
        {compare && difference === 0 && <p className="fa-notice good" ref={reveal}><CheckCircle2 size={20} aria-hidden="true" /> <span>This matches the record.</span></p>}
        {compare && difference !== null && difference !== 0 && (
          <p className="fa-notice" ref={reveal}><Scale size={20} aria-hidden="true" /> <span>The record says {formatEggs(eggs.stock)}. You counted <b>{formatEggs(Math.abs(difference))} {difference > 0 ? "more" : "fewer"}</b>.</span></p>
        )}
        {(errorFor("note") || (compare && difference !== 0)) && (
          <TextField required label="What do you think happened?" placeholder="e.g. A tray was not written down" value={note} onChange={setNote} maxLength={300} error={errorFor("note")} />
        )}
        <WhenField when={when} error={errorFor("happenedAt")} />
        <FormError>{otherError("counted", "note", "happenedAt")}</FormError>
        <Submit busy={busy}>{first || compare || when.earlier ? "Save this count" : "Compare with the record"}</Submit>
      </form>
    </Sheet>
  );
}
