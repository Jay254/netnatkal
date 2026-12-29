import { AlertCircle } from "lucide-react";
import { EGGS_PER_CRATE, formatEggs, toEggs } from "@shared/eggs";
import { NumberField } from "./Fields";

export type EggsTyped = { crates: number | null; loose: number | null };
export const NO_EGGS: EggsTyped = { crates: null, loose: null };

/** Whole eggs, or null when nothing was typed (which isn't the same as 0). */
export const eggsTyped = ({ crates, loose }: EggsTyped) => (crates === null && loose === null ? null : toEggs(crates ?? 0, loose ?? 0));

/** Crates and loose eggs next to each other, the way people count them. */
export default function EggsField({ label, value, onChange, error }: { label: string; value: EggsTyped; onChange: (v: EggsTyped) => void; error?: string }) {
  const total = eggsTyped(value);
  return (
    <fieldset className="f-field">
      <legend className="f-label">{label}</legend>
      <div className="f-eggs">
        <NumberField tall label="Crates" value={value.crates} onChange={(crates) => onChange({ ...value, crates })} />
        <NumberField tall label="Loose eggs" value={value.loose} onChange={(loose) => onChange({ ...value, loose })} />
      </div>
      {error
        ? <p className="f-error"><AlertCircle size={16} aria-hidden="true" /> {error}</p>
        : <p className="f-hint" aria-live="polite">{total === null ? `A crate is ${EGGS_PER_CRATE} eggs.` : `${total.toLocaleString("en-KE")} ${total === 1 ? "egg" : "eggs"} in all${(value.loose ?? 0) >= EGGS_PER_CRATE ? `, which is ${formatEggs(total)}` : ""}`}</p>}
    </fieldset>
  );
}
