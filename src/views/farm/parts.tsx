import { useState, type ReactNode } from "react";
import type { z } from "zod";
import type { payOrderSchema, PaymentMethod } from "@shared/schemas";
import type { ShownStatus } from "@shared/sales";
import { addDays, dayStart, farmDay } from "@shared/time";
import { Choices, NumberField, TextField } from "@/components/form/Fields";
import { Segmented } from "@/components/page/Page";
import { kes } from "./flock-types";
import { STATUS } from "./sales-types";

/* Pieces several farm pages share. */

export const StatusPill = ({ status }: { status: ShownStatus }) => <span className={`pill ${STATUS[status].pill}`}>{STATUS[status].label}</span>;

export const dayLabel = (day: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  dayStart(day).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", ...options });

export type Days = { from: string; to: string };
type Preset = "1" | "7" | "30" | "month" | "own";
const presetDays = (p: Exclude<Preset, "own">): Days => {
  const to = farmDay();
  return p === "month" ? { from: `${to.slice(0, 8)}01`, to } : { from: addDays(to, 1 - Number(p)), to };
};
export function useDays(start: Exclude<Preset, "own"> = "30") {
  const [preset, setPreset] = useState<Preset>(start);
  const [days, setDays] = useState(() => presetDays(start));
  return { preset, days, setDays, choose: (p: Preset) => { setPreset(p); if (p !== "own") setDays(presetDays(p)); } };
}
/** Which days a page shows: common choices first, then any two dates. */
export function DayRange({ state }: { state: ReturnType<typeof useDays> }) {
  const { preset, days, setDays, choose } = state;
  const today = farmDay();
  return (
    <div className="fa-range">
      <Segmented label="Which days" value={preset} onChange={choose} options={[{ value: "1", label: "Today" }, { value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "month", label: "Month" }, { value: "own", label: "Choose" }]} />
      {preset === "own" && (
        <div className="fa-dates">
          <TextField label="From" type="date" value={days.from} max={days.to} onChange={(from) => from && from <= days.to && setDays({ ...days, from })} />
          <TextField label="To" type="date" value={days.to} min={days.from} max={today} onChange={(to) => to && to >= days.from && to <= today && setDays({ ...days, to })} />
        </div>
      )}
    </div>
  );
}

type Payments = z.input<typeof payOrderSchema>["payments"];
type How = PaymentMethod | "both";
export function usePayment(code = "") {
  const [how, setHow] = useState<How>(code ? "mpesa" : "cash");
  const [given, setGiven] = useState<number | null>(null);
  const [mpesa, setMpesa] = useState<number | null>(null);
  const [typed, setTyped] = useState(code);
  return {
    how, setHow, given, setGiven, mpesa, setMpesa, code: typed, setCode: setTyped,
    /** What is sent: always the whole total. Change given back never counts as paid. */
    payments: (total: number): Payments => {
      const viaMpesa = how === "cash" ? 0 : how === "mpesa" ? total : mpesa ?? 0;
      return [
        ...(total - viaMpesa > 0 ? [{ method: "cash" as const, amount: total - viaMpesa }] : []),
        ...(how !== "cash" ? [{ method: "mpesa" as const, amount: viaMpesa, code: typed }] : []),
      ];
    },
  };
}

/** How it was paid. Cash shows the change to give; M-Pesa needs its code. */
export function PayFields({ pay, total, errorFor }: { pay: ReturnType<typeof usePayment>; total: number; errorFor: (field: string) => string | undefined }) {
  const cashDue = pay.how === "both" ? total - (pay.mpesa ?? 0) : total;
  const change = (pay.given ?? 0) - cashDue;
  // Errors name a place in the list of payments; there is only one code to be about.
  const about = (part: string) => [0, 1].map((i) => errorFor(`payments.${i}.${part}`)).find(Boolean);
  return (
    <>
      <Choices required label="How did they pay?" value={pay.how} onChange={pay.setHow} options={[{ value: "cash", label: "Cash" }, { value: "mpesa", label: "M-Pesa" }, { value: "both", label: "Some of each" }]} />
      {pay.how === "both" && <NumberField required label="How much by M-Pesa?" unit="KES" step={10} value={pay.mpesa} onChange={pay.setMpesa} error={about("amount")} />}
      {pay.how !== "cash" && <TextField required label="M-Pesa code" hint="From the message on the phone that got the money." value={pay.code} onChange={pay.setCode} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="TLT4XK81QP" maxLength={14} error={about("code") ?? errorFor("code")} />}
      {pay.how !== "mpesa" && total > 0 && (
        <NumberField label="Cash they gave you (optional)" unit="KES" step={50} value={pay.given} onChange={pay.setGiven}
          hint={pay.given === null ? `They owe ${kes(cashDue)} in cash.` : change < 0 ? `${kes(-change)} is still missing.` : <b className="fa-change">Change to give back: {kes(change)}</b>} />
      )}
    </>
  );
}

/** A search box for a list already on the page. */
export function Find({ value, onChange, placeholder, children }: { value: string; onChange: (v: string) => void; placeholder: string; children?: ReactNode }) {
  return <div className="dt-toolbar"><input type="search" className="f-input" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />{children}</div>;
}
export const matches = (find: string, ...texts: (string | null)[]) => {
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const all = texts.join(" ").toLowerCase();
  return words.every((w) => all.includes(w));
};
