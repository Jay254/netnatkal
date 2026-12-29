import { useState, type KeyboardEvent } from "react";

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  invalid?: boolean;
  autoFocus?: boolean;
  /** True while the field is in use with its text hidden (the hen shuts her eyes). */
  onHiddenTyping?: (active: boolean) => void;
};

/** Password box with a Show/Hide button and a Caps Lock warning. */
export default function PasswordInput({ id, value, onChange, autoComplete, invalid, autoFocus, onHiddenTyping }: Props) {
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const checkCaps = (e: KeyboardEvent) => setCapsLock(e.getModifierState?.("CapsLock") ?? false);

  return (
    <>
      <div className="lg-secret">
        <input
          id={id}
          className="lg-input"
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
          aria-invalid={invalid}
          aria-describedby={capsLock ? `${id}-caps` : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onFocus={() => onHiddenTyping?.(!shown)}
          onBlur={() => {
            onHiddenTyping?.(false);
            setCapsLock(false);
          }}
          required
        />
        <button type="button" className="lg-show" onClick={() => setShown(!shown)} aria-label={shown ? "Hide password" : "Show password"}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {capsLock && <p className="lg-note" id={`${id}-caps`}>Caps Lock is on.</p>}
    </>
  );
}
