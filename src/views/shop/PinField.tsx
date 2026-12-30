import { TextField } from "@/components/form/Fields";

export default function PinField({ label, hint, error, value, onChange, isNew, onTyping }: { label: string; hint?: string; error?: string; value: string; onChange: (v: string) => void; isNew?: boolean; onTyping?: (active: boolean) => void }) {
  return (
    <TextField
      required label={label} hint={hint} error={error} type="password" inputMode="numeric" autoComplete={isNew ? "new-password" : "current-password"} className="f-input f-pin"
      onFocus={() => onTyping?.(true)} onBlur={() => onTyping?.(false)}
      value={value} onChange={(v) => onChange(v.replace(/\D/g, "").slice(0, 6))}
    />
  );
}
