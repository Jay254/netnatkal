import { useState } from "react";
import { AlertCircle, Plus } from "lucide-react";
import { EGGS_PER_TRAY, formatEggs, toEggs } from "@shared/eggs";
import { LabelRow, NumberField } from "./Fields";

export type EggsTyped = { trays: number | null; loose: number | null };
export const NO_EGGS: EggsTyped = { trays: null, loose: null };

/** Whole eggs, or null when nothing was typed (which isn't the same as 0). */
export const eggsTyped = ({ trays, loose }: EggsTyped) => (trays === null && loose === null ? null : toEggs(trays ?? 0, loose ?? 0));

/** Trays, the way the farm counts. A tray that isn't full is added on request; `few` shows it at once, for amounts that rarely fill a tray. */
export default function EggsField({ label, required, few, value, onChange, error }: { label: string; required?: boolean; few?: boolean; value: EggsTyped; onChange: (v: EggsTyped) => void; error?: string }) {
  const [part, setPart] = useState(Boolean(few));
  const total = eggsTyped(value);
  const over = (value.loose ?? 0) >= EGGS_PER_TRAY;
  return (
    <fieldset className="f-field">
      <legend className="f-legend"><LabelRow label={label} required={required} /></legend>
      <div className={part ? "f-eggs" : "f-eggs one"}>
        <NumberField tall label={part ? "Full trays" : "Trays"} value={value.trays} onChange={(trays) => onChange({ ...value, trays })} />
        {part && <NumberField tall label="Eggs in a part tray" value={value.loose} onChange={(loose) => onChange({ ...value, loose })} />}
      </div>
      {!part && <button type="button" className="f-link f-part" onClick={() => setPart(true)}><Plus size={17} aria-hidden="true" /> One tray isn&apos;t full</button>}
      {error
        ? <p className="f-error"><AlertCircle size={16} aria-hidden="true" /> {error}</p>
        : <p className="f-hint" aria-live="polite">{total === null || !over ? `A full tray is ${EGGS_PER_TRAY} eggs.` : `That is ${formatEggs(total)}.`}</p>}
    </fieldset>
  );
}
