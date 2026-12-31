import { AlertCircle } from "lucide-react";
import { EGGS_PER_TRAY, formatEggs, toEggs } from "@shared/eggs";
import { LabelRow, NumberField } from "./Fields";

export type EggsTyped = { trays: number | null; loose: number | null };
export const NO_EGGS: EggsTyped = { trays: null, loose: null };

/** Whole eggs, or null when nothing was typed (which isn't the same as 0). */
export const eggsTyped = ({ trays, loose }: EggsTyped) => (trays === null && loose === null ? null : toEggs(trays ?? 0, loose ?? 0));

/** Trays, the way the farm counts: full trays and the eggs of a part tray, side by side. */
export default function EggsField({ label, required, value, onChange, error }: { label: string; required?: boolean; value: EggsTyped; onChange: (v: EggsTyped) => void; error?: string }) {
  const total = eggsTyped(value);
  const over = (value.loose ?? 0) >= EGGS_PER_TRAY;
  return (
    <fieldset className="f-field">
      <legend className="f-legend"><LabelRow label={label} required={required} /></legend>
      <div className="f-eggs">
        <NumberField tall label="Full trays" value={value.trays} onChange={(trays) => onChange({ ...value, trays })} />
        <NumberField tall label="Eggs in a part tray" value={value.loose} onChange={(loose) => onChange({ ...value, loose })} />
      </div>
      {error
        ? <p className="f-error"><AlertCircle size={16} aria-hidden="true" /> {error}</p>
        : <p className="f-hint" aria-live="polite">{total === null || !over ? `A full tray is ${EGGS_PER_TRAY} eggs.` : `That is ${formatEggs(total)}.`}</p>}
    </fieldset>
  );
}
