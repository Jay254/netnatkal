import { use, useCallback, useId, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CalendarDays, Check, Gauge, Mail, Minus, Phone, Plus } from "lucide-react";
import AppLoader from "@/components/shared/AppLoader";
import { SheetClose, SheetSteps } from "./sheet-close";

/* Form pieces sized for thumbs, for both sides of the app (styles: .f-* in styles/forms.css). */

const OPTIONAL = " (optional)";

type Layout = {
  /** Shows a red star. */
  required?: boolean;
  /** Shares its line with another half on a computer. */
  half?: boolean;
};
type FieldProps = Layout & { label: string; hint?: ReactNode; error?: string };
const fieldClass = ({ half }: Layout) => `f-field${half ? " half" : ""}`;

/** A label ending in "(optional)" gets that word on the right instead. */
export function LabelRow({ label, required, ...more }: { label: string; required?: boolean; htmlFor?: string }) {
  const optional = label.endsWith(OPTIONAL);
  const text = optional ? label.slice(0, -OPTIONAL.length) : label;
  const name = `f-label${required ? " req" : ""}`;
  return <span className="f-label-row">{more.htmlFor ? <label className={name} htmlFor={more.htmlFor}>{text}</label> : <span className={name}>{text}</span>}{optional && <span className="fm-hint">Optional</span>}</span>;
}

function Wrap({ id, label, hint, error, children, ...layout }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={fieldClass(layout)}>
      <LabelRow label={label} required={layout.required} htmlFor={id} />
      {children}
      {hint && !error && <p className="f-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="f-error" id={`${id}-hint`}><AlertCircle size={16} aria-hidden="true" /> {error}</p>}
    </div>
  );
}
const describe = (id: string, { hint, error, required }: Omit<FieldProps, "label">) => ({ id, "aria-required": required || undefined, "aria-invalid": error ? true : undefined, "aria-describedby": hint || error ? `${id}-hint` : undefined });

export function TextField({ label, hint, error, required, half, onChange, ...input }: FieldProps & Omit<ComponentProps<"input">, "onChange"> & { onChange: (v: string) => void }) {
  const id = useId();
  const Icon = input.type === "tel" ? Phone : input.type === "email" ? Mail : null;
  const box = <input className="f-input" {...input} {...describe(id, { hint, error, required })} onChange={(e) => onChange(e.target.value)} />;
  return (
    <Wrap id={id} label={label} hint={hint} error={error} required={required} half={half}>
      {Icon ? <span className="f-with-icon">{box}<Icon size={18} aria-hidden="true" /></span> : box}
    </Wrap>
  );
}

const FARM_DATE: Intl.DateTimeFormatOptions = { timeZone: "Africa/Nairobi", weekday: "short", day: "numeric", month: "short", year: "numeric" };
/** "Wed, 30 Dec 2026", or with the time "Wed, 30 Dec 2026, 14:05": the same on every phone, whatever its language. */
const shownDate = (value: string, time?: boolean) => {
  const at = new Date(time ? `${value}:00+03:00` : `${value}T00:00:00+03:00`);
  if (!value || Number.isNaN(at.getTime())) return "";
  return time ? at.toLocaleString("en-KE", { ...FARM_DATE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : at.toLocaleDateString("en-KE", FARM_DATE);
};

/**
 * A day (YYYY-MM-DD), or with `time` a day and time (YYYY-MM-DDTHH:mm, Nairobi). The box shows the date the farm's way;
 * the phone's own picker sits under it, unseen, and opens on a tap.
 */
export function DateField({ label, hint, error, required, half, value, onChange, time, min, max }: FieldProps & { value: string; onChange: (v: string) => void; time?: boolean; min?: string; max?: string }) {
  const id = useId();
  const shown = shownDate(value, time);
  return (
    <Wrap id={id} label={label} hint={hint} error={error} required={required} half={half}>
      <span className="f-date">
        <input
          className="f-input" type={time ? "datetime-local" : "date"} value={value} min={min} max={max} {...describe(id, { hint, error, required })}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* the browser opens its own */ } }}
        />
        <span className={`f-input f-date-face${shown ? "" : " empty"}`} aria-hidden="true"><CalendarDays size={18} />{shown || (time ? "Choose a day and time" : "Choose a day")}</span>
      </span>
    </Wrap>
  );
}

export function SelectField({ label, hint, error, required, half, value, onChange, children }: FieldProps & { value: string; onChange: (v: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error} required={required} half={half}>
      <select className="f-input f-select" value={value} onChange={(e) => onChange(e.target.value)} {...describe(id, { hint, error, required })}>{children}</select>
    </Wrap>
  );
}

/** Whole numbers with the number keypad and +/- buttons. Empty is null, so "nothing typed" is never saved as 0. */
export function NumberField({ label, hint, error, required, half, value, onChange, min = 0, step = 1, unit, tall }: FieldProps & {
  value: number | null; onChange: (v: number | null) => void; min?: number; step?: number; unit?: string;
  /** The buttons go under the number, so two of these fit next to each other. */
  tall?: boolean;
}) {
  const id = useId();
  const move = (by: number) => onChange(Math.max(min, (value ?? 0) + by));
  return (
    <Wrap id={id} label={label} hint={hint} error={error} required={required} half={half}>
      <div className={`f-number${tall ? " tall" : ""}`}>
        <button type="button" className="f-step" onClick={() => move(-step)} disabled={(value ?? 0) <= min} aria-label={`${label}: ${step} less`}><Minus aria-hidden="true" /></button>
        <div className="f-number-box">
          {unit && <span aria-hidden="true">{unit}</span>}
          <input
            className="f-input" inputMode="numeric" autoComplete="off" placeholder="0" value={value ?? ""} {...describe(id, { hint, error, required })}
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

/** Pick one of a few, all visible: pills, or cards when an option needs explaining. */
export function Choices<T extends string>({ label, error, required, half, value, options, onChange }: Layout & {
  label: string; error?: string; value: T | null; options: readonly { value: T; label: string; hint?: string }[]; onChange: (v: T) => void;
}) {
  const name = useId();
  const cards = options.some((o) => o.hint);
  return (
    <fieldset className={fieldClass({ half })} aria-required={required}>
      <legend className="f-legend"><LabelRow label={label} required={required} /></legend>
      <div className={`f-choices${cards ? " cards" : ""}`}>
        {options.map((o) => (
          <label key={o.value} className={`f-choice${o.value === value ? " on" : ""}`}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            {cards && <span className="fm-card-tile" aria-hidden="true">{o.value === value && <Check size={15} strokeWidth={3} />}</span>}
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

/** The save button, with Cancel beside it in a sheet. `about` is who or what the form is about, shown once typed and only if the title doesn't already say it. `alone` is for a small form that has its own way back. */
export function Submit({ busy, children, busyLabel = "Saving…", about, alone, off }: { busy: boolean; off?: boolean; children: ReactNode; busyLabel?: string; about?: string; alone?: boolean }) {
  const close = use(SheetClose);
  const sheet = use(SheetSteps);
  const formId = useId();
  // In a sheet the buttons are below the part that scrolls, so outside the form: its id ties them to it.
  const mark = useCallback((el: HTMLElement | null) => { const form = el?.closest("form"); if (form) form.id = formId; }, [formId]);
  const below = sheet && !alone;
  const buttons = (
    <div className="f-save">
      {below && <p className="fm-status"><Gauge size={15} aria-hidden="true" /><b>{sheet.title}</b><span>{[about?.trim() && !sheet.title.includes(about.trim()) && about.trim(), sheet.percent !== null && `${sheet.percent}%`].filter(Boolean).map((t) => ` · ${t}`)}</span></p>}
      {close && !alone && <button type="button" className="f-btn" onClick={close} disabled={busy}>Cancel</button>}
      <button type="submit" form={below ? formId : undefined} className="f-btn f-btn-main" disabled={busy || off}>
        {busy ? <><AppLoader size={20} color="currentColor" /> {busyLabel}</> : <><Check size={18} aria-hidden="true" /><span>{children}</span></>}
      </button>
    </div>
  );
  return below ? <><span hidden ref={mark} />{sheet.footer && createPortal(buttons, sheet.footer)}</> : buttons;
}
