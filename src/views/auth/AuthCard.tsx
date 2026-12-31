import { useState, useSyncExternalStore, type InputHTMLAttributes, type ReactNode } from "react";
import { AlertCircle, Eye, EyeOff, Lock, type LucideIcon } from "lucide-react";
import { COMPANY } from "@shared/brand";
import FarmMark from "@/components/FarmMark";
import AppLoader from "@/components/shared/AppLoader";
import { Link, useCommitLocationState } from "@/lib/router";

/* What the sign-in and sign-up pages are made of. */

export const FOCUS = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-navy";
export const LINK = `inline-flex min-h-11 items-center rounded font-bold text-navy underline-offset-2 hover:underline sm:min-h-8 ${FOCUS}`;
export const SMALL = "text-center text-[14px] leading-snug text-gray-600";

const never = () => () => undefined;
/** The page somebody was on their way to (?next=). Null while the server draws the page. */
export const useWanted = () => useSyncExternalStore(never, () => new URLSearchParams(window.location.search).get("next"), () => null);

/** `covered` is whether `over`, a sheet that slides up over the card, is in the way of the rest. */
export function AuthCard({ title, lead, children, covered = false, over }: { title: string; lead?: string; children: ReactNode; covered?: boolean; over?: ReactNode }) {
  useCommitLocationState();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-sky p-4 text-navy">
      <div className="relative w-full max-w-[380px] overflow-hidden rounded-3xl bg-white shadow-xl">
        <div inert={covered} className="p-5 sm:p-6">
          <div className="mb-5 flex flex-col items-center text-center">
            <Link to="/" aria-label={`${COMPANY}, first page`} className={`mb-4 rounded-full ${FOCUS}`}><FarmMark size={80} /></Link>
            <h1 className="text-balance text-[19px] font-bold leading-snug">{title}</h1>
            {lead && <p className="mt-1.5 text-balance text-[14.5px] leading-snug text-gray-600">{lead}</p>}
          </div>
          {children}
        </div>
        {over}
      </div>
    </main>
  );
}

export const AuthError = ({ children }: { children?: string }) => (children ? <p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-[14.5px] font-medium leading-snug text-red-700">{children}</p> : null);

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> & { icon: LucideIcon; label: string; onChange: (value: string) => void; hint?: string; error?: string; end?: ReactNode };
/** 56px on phones, 44px with a mouse. The text is 16px on phones, or an iPhone zooms in. */
export function AuthField({ icon: Icon, label, onChange, hint, error, end, placeholder = label, ...input }: FieldProps) {
  const note = `${input.name}-note`;
  return (
    <div>
      <div className="relative">
        <Icon aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-gray-600" />
        <input
          aria-invalid={!!error} {...input} aria-label={label} aria-describedby={error || hint ? note : undefined} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
          className={`h-14 w-full rounded-xl border-2 border-transparent bg-gray-100 pl-11 font-medium text-navy outline-none transition placeholder:text-gray-600 focus:border-navy focus:bg-white aria-[invalid=true]:border-red-600 sm:h-11 sm:text-[14.5px] ${end ? "pr-14" : "pr-4"}`}
        />
        {end}
      </div>
      {error ? <FieldError id={note}>{error}</FieldError> : hint && <p id={note} className="ml-1 mt-1.5 text-[14px] leading-snug text-gray-600">{hint}</p>}
    </div>
  );
}
/** Also scrolled to by useSubmit, which looks for .f-error. */
export const FieldError = ({ id, children }: { id?: string; children: string }) => <p id={id} role="alert" className="f-error ml-1 !mt-1.5"><AlertCircle size={16} aria-hidden="true" /> {children}</p>;

/** A PIN or password, with an eye to show it and a warning about Caps Lock. */
export function SecretField({ hint, ...field }: Omit<FieldProps, "icon" | "end" | "type">) {
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  return (
    <AuthField
      {...field} icon={Lock} type={shown ? "text" : "password"} autoCapitalize="none" spellCheck={false} hint={capsLock ? "Caps Lock is on." : hint}
      onKeyUp={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)} onBlur={() => setCapsLock(false)}
      end={<button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide what I typed" : "Show what I typed"} className={`absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-gray-600 hover:text-navy ${FOCUS}`}>{shown ? <EyeOff size={19} /> : <Eye size={19} />}</button>}
    />
  );
}

export const AuthButton = ({ busy, busyLabel, children }: { busy: boolean; busyLabel: string; children: ReactNode }) => (
  <button type="submit" disabled={busy} className={`flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-navy font-bold text-white transition hover:bg-navy/90 active:scale-[.98] disabled:cursor-progress sm:h-11 sm:text-[14.5px] ${FOCUS}`}>
    {busy ? <><AppLoader size={18} color="#fff" /> {busyLabel}</> : children}
  </button>
);
