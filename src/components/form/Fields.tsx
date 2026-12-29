import { useId, type ComponentProps, type ReactNode } from "react";
import { AlertCircle, Minus, Plus } from "lucide-react";
import AppLoader from "@/components/shared/AppLoader";

/* Form pieces sized for thumbs, for both sides of the app (styles: .f-* in styles/forms.css). */

type FieldProps = { label: string; hint?: ReactNode; error?: string };

function Wrap({ id, label, hint, error, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="f-field">
      <label className="f-label" htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <p className="f-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="f-error" id={`${id}-hint`}><AlertCircle size={16} aria-hidden="true" /> {error}</p>}
    </div>
  );
}
const describe = (id: string, { hint, error }: Omit<FieldProps, "label">) => ({ id, "aria-invalid": error ? true : undefined, "aria-describedby": hint || error ? `${id}-hint` : undefined });

export function TextField({ label, hint, error, onChange, ...input }: FieldProps & Omit<ComponentProps<"input">, "onChange"> & { onChange: (v: string) => void }) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <input className="f-input" {...input} {...describe(id, { hint, error })} onChange={(e) => onChange(e.target.value)} />
    </Wrap>
  );
}

export function SelectField({ label, hint, error, value, onChange, children }: FieldProps & { value: string; onChange: (v: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <select className="f-input f-select" value={value} onChange={(e) => onChange(e.target.value)} {...describe(id, { hint, error })}>{children}</select>
    </Wrap>
  );
}

/** Whole numbers with the number keypad and +/- buttons. Empty is null, so "nothing typed" is never saved as 0. */
export function NumberField({ label, hint, error, value, onChange, min = 0, step = 1, unit, tall }: FieldProps & {
  value: number | null; onChange: (v: number | null) => void; min?: number; step?: number; unit?: string;
  /** The buttons go under the number, so two of these fit next to each other. */
  tall?: boolean;
}) {
  const id = useId();
  const move = (by: number) => onChange(Math.max(min, (value ?? 0) + by));
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <div className={`f-number${tall ? " tall" : ""}`}>
        <button type="button" className="f-step" onClick={() => move(-step)} disabled={(value ?? 0) <= min} aria-label={`${label}: ${step} less`}><Minus aria-hidden="true" /></button>
        <div className="f-number-box">
          {unit && <span aria-hidden="true">{unit}</span>}
          <input
            className="f-input" inputMode="numeric" autoComplete="off" placeholder="0" value={value ?? ""} {...describe(id, { hint, error })}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 7);
              onChange(digits ? Number(digits) : null);
            }}
          />
        </div>
        <button type="button" className="f-step" onClick={() => move(step)} aria-label={`${label}: ${step} more`}><Plus aria-hidden="true" /></button>
      </div>
    </Wrap>
  );
}

/** Pick one of a few, all visible. */
export function Choices<T extends string>({ label, error, value, options, onChange }: {
  label: string; error?: string; value: T | null; options: readonly { value: T; label: string; hint?: string }[]; onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="f-field">
      <legend className="f-label">{label}</legend>
      <div className="f-choices">
        {options.map((o) => (
          <label key={o.value} className={`f-choice${o.value === value ? " on" : ""}`}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span><b>{o.label}</b>{o.hint && <small>{o.hint}</small>}</span>
          </label>
        ))}
      </div>
      {error && <p className="f-error"><AlertCircle size={16} aria-hidden="true" /> {error}</p>}
    </fieldset>
  );
}

export function Tick({ label, checked, onChange, error }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  return (
    <div className="f-field">
      <label className="f-tick"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>
      {error && <p className="f-error"><AlertCircle size={16} aria-hidden="true" /> {error}</p>}
    </div>
  );
}

export const FormError = ({ children }: { children?: string }) =>
  children ? <p className="f-alert" role="alert"><AlertCircle size={20} aria-hidden="true" /> {children}</p> : null;

export function Submit({ busy, children, busyLabel = "Saving…" }: { busy: boolean; children: ReactNode; busyLabel?: string }) {
  return (
    <div className="f-save">
      <button type="submit" className="f-btn f-btn-main" disabled={busy}>
        {busy ? <><AppLoader size={20} color="currentColor" /> {busyLabel}</> : children}
      </button>
    </div>
  );
}
