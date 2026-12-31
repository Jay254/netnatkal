"use client";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CheckCircle2, ChevronDown, Eye, EyeOff, Lock, Mail, Phone } from "lucide-react";
import { COMPANY } from "@shared/brand";
import { canSkip, pageAfterSignIn, sideOf, type Side } from "@shared/signIn";
import FarmMark from "@/components/FarmMark";
import AppLoader from "@/components/shared/AppLoader";
import { useCustomer, useStaff } from "@/context/session";
import { Link, useCommitLocationState, useNavigate } from "@/lib/router";
import { errorMessage, farmApi, shopApi } from "@/services/api";

const WAYS = {
  phone: { icon: Phone, pick: "Use your phone number", who: "Customers and farm staff", label: "Phone number", ask: "Enter your phone number", secret: "PIN or password", askSecret: "Enter your PIN or password" },
  email: { icon: Mail, pick: "Use your email address", who: "Farm staff", label: "Email address", ask: "Enter your email address", secret: "Password", askSecret: "Enter your password" },
};
type Way = keyof typeof WAYS;

// 56px on phones, 44px with a mouse. Text of 16px on phones, or the iPhone zooms in.
const FIELD = "h-14 w-full rounded-xl border-2 border-transparent bg-gray-100 pl-11 font-medium text-navy outline-none transition placeholder:text-gray-600 focus:border-navy focus:bg-white sm:h-11 sm:text-[14.5px]";
const FIELD_ICON = "pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-gray-600";
const LINK = "inline-flex min-h-11 items-center rounded font-bold text-navy underline-offset-2 hover:underline sm:min-h-8";
const FOCUS = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-navy";

const wanted = () => new URLSearchParams(window.location.search).get("next");

/** The only sign-in page. What was typed says whether it is a customer or staff, and everybody goes to their own side. */
export default function Login() {
  const staff = useStaff();
  const customer = useCustomer();
  const navigate = useNavigate();
  const [way, setWay] = useState<Way>("phone");
  const [picking, setPicking] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [secret, setSecret] = useState("");
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const opener = useRef<HTMLButtonElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const { icon: Icon, pick, label, ask, secret: secretLabel, askSecret } = WAYS[way];
  useCommitLocationState();

  // Already signed in: straight on.
  const isStaff = !!staff.user;
  const isCustomer = !!customer.user;
  useEffect(() => {
    const next = wanted();
    const signedIn: Side[] = [...(isStaff ? ["staff" as const] : []), ...(isCustomer ? ["customer" as const] : [])];
    const side = signedIn.find((s) => canSkip(s, next));
    if (side) navigate(pageAfterSignIn(side, next), { replace: true });
  }, [isStaff, isCustomer, navigate]);

  useEffect(() => {
    if (picking) options.current?.querySelector<HTMLButtonElement>("[aria-checked=true]")?.focus();
  }, [picking]);
  const closePicker = () => {
    setPicking(false);
    // After the form can be reached again.
    requestAnimationFrame(() => opener.current?.focus());
  };
  const choose = (next: Way) => {
    if (next !== way) {
      setWay(next);
      setIdentifier("");
      setError("");
    }
    closePicker();
  };
  const pickerKeys = (e: KeyboardEvent) => {
    if (e.key === "Escape") closePicker();
    if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const all = [...(options.current?.querySelectorAll("button") ?? [])];
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + 1) % all.length]?.focus();
  };

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    const name = identifier.trim();
    if (!name) return setError(`${ask}.`);
    if (!secret) return setError(`${askSecret}.`);
    const side = sideOf(name, secret);
    if (!side) return setError("A customer PIN is 6 numbers. Check it and try again.");
    setError("");
    setBusy(true);
    try {
      if (side === "staff") await farmApi.post("/auth/login", { identifier: name, password: secret });
      else await shopApi.post("/auth/login", { phone: name, pin: secret });
      navigate(pageAfterSignIn(side, wanted()), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-sky p-4 text-navy">
      <div className="relative w-full max-w-[380px] overflow-hidden rounded-3xl bg-white shadow-xl">
        <div inert={picking} className="p-5 sm:p-6">
          <div className="mb-5 flex flex-col items-center text-center">
            <Link to="/" aria-label={`${COMPANY}, first page`} className={`mb-4 rounded-full ${FOCUS}`}><FarmMark size={80} /></Link>
            <h1 className="text-balance text-[19px] font-bold leading-snug">Welcome back to {COMPANY}</h1>
          </div>

          <form onSubmit={signIn} noValidate className="space-y-4">
            {error && <p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-[14.5px] font-medium leading-snug text-red-700">{error}</p>}

            <div className="space-y-1.5">
              <p id="way" className="ml-1 text-[14px] font-bold text-gray-700">Sign in using</p>
              <button ref={opener} type="button" onClick={() => setPicking(true)} aria-haspopup="dialog" aria-expanded={picking} aria-describedby="way" className={`flex h-14 w-full items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 font-medium text-gray-700 transition-colors hover:bg-gray-100 sm:h-11 sm:text-[14.5px] ${FOCUS}`}>
                <span className="flex items-center gap-3 text-left leading-tight"><Icon aria-hidden="true" className="size-[18px] shrink-0 text-gray-600" />{pick}</span>
                <ChevronDown aria-hidden="true" className="shrink-0 size-[18px] text-gray-600" />
              </button>
            </div>

            <div className="relative">
              <Icon aria-hidden="true" className={FIELD_ICON} />
              <input key={way} aria-label={label} placeholder={ask} type={way === "email" ? "email" : "tel"} autoComplete="username" autoCapitalize="none" spellCheck={false} aria-invalid={!!error} value={identifier} onChange={(e) => setIdentifier(e.target.value)} className={`${FIELD} pr-4`} />
            </div>

            <div>
              <div className="relative">
                <Lock aria-hidden="true" className={FIELD_ICON} />
                <input aria-label={secretLabel} placeholder={secretLabel} type={shown ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" spellCheck={false} aria-invalid={!!error} aria-describedby={capsLock ? "caps" : undefined} value={secret} onChange={(e) => setSecret(e.target.value)} onKeyUp={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)} onBlur={() => setCapsLock(false)} className={`${FIELD} pr-14`} />
                <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide what I typed" : "Show what I typed"} className={`absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-gray-600 hover:text-navy ${FOCUS}`}>{shown ? <EyeOff size={19} /> : <Eye size={19} />}</button>
              </div>
              {capsLock && <p id="caps" className="ml-1 mt-1.5 text-[14px] font-medium text-amber-700">Caps Lock is on.</p>}
            </div>

            <button type="submit" disabled={busy} className={`flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-navy font-bold text-white transition hover:bg-navy/90 active:scale-[.98] disabled:cursor-progress sm:h-11 sm:text-[14.5px] ${FOCUS}`}>
              {busy ? <><AppLoader size={18} color="#fff" /> Signing in…</> : "Sign in to your account"}
            </button>

            <div className="text-center text-[14px] leading-snug text-gray-600">
              {way === "phone" && <p>Forgot your PIN? Call the farm.</p>}
              <Link to="/farm/forgot-password" className={`${LINK} ${FOCUS}`}>{way === "phone" ? "Forgot a staff password?" : "Forgot your password?"}</Link>
            </div>
          </form>

          <div className="mt-3 border-t border-gray-200 pt-3 text-center text-[14px] leading-snug text-gray-600">
            <p>Buying eggs for the first time? <Link to="/signup" className={`${LINK} ${FOCUS}`}>Make an account</Link></p>
            <p>Staff: the farm owner sets up your account.</p>
          </div>
        </div>

        {/* Always here, so it can slide both ways. Nothing in it can be reached while it is down. */}
        <div inert={!picking} className="absolute inset-0 z-10 overflow-hidden" onKeyDown={pickerKeys}>
          <div aria-hidden="true" onClick={closePicker} className={`absolute inset-0 bg-black/40 transition-opacity duration-300 motion-reduce:duration-0 ${picking ? "opacity-100" : "opacity-0"}`} />
          <div role="dialog" aria-modal="true" aria-labelledby="picker" className={`absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-5 transition-transform duration-300 ease-out motion-reduce:duration-0 ${picking ? "translate-y-0" : "translate-y-full"}`}>
            <div aria-hidden="true" className="mx-auto mb-4 h-1 w-10 rounded-full bg-gray-300" />
            <h2 id="picker" className="mb-5 text-center font-bold">Sign in using</h2>
            <div ref={options} role="radiogroup" aria-labelledby="picker" className="space-y-2.5">
              {(Object.keys(WAYS) as Way[]).map((key) => {
                const { icon: WayIcon, pick: text, who } = WAYS[key];
                const on = key === way;
                return (
                  <button key={key} type="button" role="radio" aria-checked={on} onClick={() => choose(key)} className={`flex min-h-16 w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors ${on ? "border-navy/30 bg-sky/60" : "border-gray-200 bg-gray-50 hover:bg-gray-100"} ${FOCUS}`}>
                    <WayIcon aria-hidden="true" className="size-[18px] shrink-0" />
                    <span className="grow leading-snug"><b className="block text-[15px]">{text}</b><span className="text-[14px] text-gray-600">{who}</span></span>
                    {on && <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
