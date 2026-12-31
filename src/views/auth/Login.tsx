"use client";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CheckCircle2, ChevronDown, Mail, Phone } from "lucide-react";
import { COMPANY } from "@shared/brand";
import { canSkip, pageAfterSignIn, sideOf, type Side } from "@shared/signIn";
import { useCustomer, useStaff } from "@/context/session";
import { Link, useNavigate } from "@/lib/router";
import { errorMessage, farmApi, shopApi } from "@/services/api";
import { AuthButton, AuthCard, AuthError, AuthField, FOCUS, LINK, SecretField, SMALL, useWanted } from "./AuthCard";

const WAYS = {
  phone: { icon: Phone, pick: "Use your phone number", who: "Customers and farm staff", label: "Phone number", ask: "Enter your phone number", secret: "PIN or password", askSecret: "Enter your PIN or password" },
  email: { icon: Mail, pick: "Use your email address", who: "Farm staff", label: "Email address", ask: "Enter your email address", secret: "Password", askSecret: "Enter your password" },
};
type Way = keyof typeof WAYS;

/** The only sign-in page. What was typed says whether it is a customer or staff, and everybody goes to their own side. */
export default function Login() {
  const staff = useStaff();
  const customer = useCustomer();
  const navigate = useNavigate();
  const wanted = useWanted();
  const [way, setWay] = useState<Way>("phone");
  const [picking, setPicking] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const opener = useRef<HTMLButtonElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const { icon: Icon, pick, label, ask, secret: secretLabel, askSecret } = WAYS[way];

  // Already signed in: straight on.
  const isStaff = !!staff.user;
  const isCustomer = !!customer.user;
  useEffect(() => {
    const signedIn: Side[] = [...(isStaff ? ["staff" as const] : []), ...(isCustomer ? ["customer" as const] : [])];
    const side = signedIn.find((s) => canSkip(s, wanted));
    if (side) navigate(pageAfterSignIn(side, wanted), { replace: true });
  }, [isStaff, isCustomer, wanted, navigate]);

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
      navigate(pageAfterSignIn(side, wanted), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  // Always on the page, so it can slide both ways. Nothing in it can be reached while it is down.
  const sheet = (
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
  );
  return (
    <AuthCard title={`Welcome back to ${COMPANY}`} covered={picking} over={sheet}>
      <form onSubmit={signIn} noValidate className="space-y-4">
        <AuthError>{error}</AuthError>

        <div className="space-y-1.5">
          <p id="way" className="ml-1 text-[14px] font-bold text-gray-700">Sign in using</p>
          <button ref={opener} type="button" onClick={() => setPicking(true)} aria-haspopup="dialog" aria-expanded={picking} aria-describedby="way" className={`flex h-14 w-full items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 font-medium text-gray-700 transition-colors hover:bg-gray-100 sm:h-11 sm:text-[14.5px] ${FOCUS}`}>
            <span className="flex items-center gap-3 text-left leading-tight"><Icon aria-hidden="true" className="size-[18px] shrink-0 text-gray-600" />{pick}</span>
            <ChevronDown aria-hidden="true" className="shrink-0 size-[18px] text-gray-600" />
          </button>
        </div>

        <AuthField key={way} icon={Icon} name="identifier" label={label} placeholder={ask} type={way === "email" ? "email" : "tel"} autoComplete="username" autoCapitalize="none" spellCheck={false} aria-invalid={!!error} value={identifier} onChange={setIdentifier} />
        <SecretField name="secret" label={secretLabel} autoComplete="current-password" aria-invalid={!!error} value={secret} onChange={setSecret} />
        <AuthButton busy={busy} busyLabel="Signing in…">Sign in to your account</AuthButton>

        <div className={SMALL}>
          {way === "phone" && <p>Forgot your PIN? Call the farm.</p>}
          <Link to="/farm/forgot-password" className={LINK}>{way === "phone" ? "Forgot a staff password?" : "Forgot your password?"}</Link>
        </div>
      </form>

      <div className={`mt-3 border-t border-gray-200 pt-3 ${SMALL}`}>
        <p>Buying eggs for the first time? <Link to={wanted ? `/signup?next=${encodeURIComponent(wanted)}` : "/signup"} className={LINK}>Make an account</Link></p>
        <p>Staff: the farm owner sets up your account.</p>
      </div>
    </AuthCard>
  );
}
