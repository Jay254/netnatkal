import { useState } from "react";
import { farmDay, formatMoment, fromFarmInput, toFarmInput } from "@shared/time";
import { TextField } from "./Fields";

/**
 * When it happened: now, unless the person says earlier. "Now" is fixed at the first try to save,
 * so sending the same entry again is recognised as the same entry.
 */
export function useWhen() {
  const [earlier, setEarlier] = useState(false);
  const [typed, setTyped] = useState(toFarmInput);
  const [fixed, setFixed] = useState<string | null>(null);
  return {
    earlier, setEarlier, typed, setTyped,
    /** The farm's day it falls on. */
    day: earlier && typed ? typed.slice(0, 10) : farmDay(),
    /** For the server; empty when the date isn't complete. */
    moment: () => {
      if (earlier) {
        const at = fromFarmInput(typed);
        return Number.isNaN(at.getTime()) ? "" : at.toISOString();
      }
      const now = fixed ?? new Date().toISOString();
      setFixed(now);
      return now;
    },
  };
}

export function WhenField({ when, error }: { when: ReturnType<typeof useWhen>; error?: string }) {
  if (when.earlier || error) {
    return <TextField label="When?" type="datetime-local" value={when.typed} max={toFarmInput()} onChange={(v) => { when.setEarlier(true); when.setTyped(v); }} error={error} />;
  }
  return (
    <p className="fa-when">
      <span>When? <b>Just now</b><small>{formatMoment(new Date())}</small></span>
      <button type="button" className="f-link" onClick={() => when.setEarlier(true)}>Earlier</button>
    </p>
  );
}

/** A note nobody has to write: one tap opens it. */
export function NoteField({ value, onChange, error }: { value: string | null; onChange: (v: string) => void; error?: string }) {
  return value === null
    ? <button type="button" className="f-link" onClick={() => onChange("")}>Add a note</button>
    : <TextField label="Note" value={value} onChange={onChange} maxLength={300} error={error} autoFocus />;
}
