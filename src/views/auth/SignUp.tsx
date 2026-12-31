"use client";
import { useState, type FormEvent } from "react";
import { Phone, User } from "lucide-react";
import { signUpSchema } from "@shared/schemas";
import { pageAfterSignIn, signInPage } from "@shared/signIn";
import { useCustomer, type CustomerUser } from "@/context/session";
import { Link, Navigate } from "@/lib/router";
import { useSubmit } from "@/lib/useSubmit";
import { shopApi } from "@/services/api";
import { AuthButton, AuthCard, AuthError, AuthField, FieldError, FOCUS, LINK, SecretField, SMALL, useWanted } from "./AuthCard";

/** Customers make their own account here. It can never become a staff account: the owner makes those. */
export default function SignUp() {
  const { user, signedIn } = useCustomer();
  const wanted = useWanted();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const { busy, submit, errorFor, otherError } = useSubmit();
  // Somebody new is here to order, unless they were on their way to another page.
  if (user) return <Navigate to={pageAfterSignIn("customer", wanted ?? "/#order")} replace />;
  const save = (e: FormEvent) => {
    e.preventDefault();
    void submit(signUpSchema, { name, phone, pin, privacy: privacy as true }, async (v) => signedIn((await shopApi.post<{ user: CustomerUser }>("/auth/signup", v)).data.user));
  };
  const privacyError = errorFor("privacy");
  return (
    <AuthCard title="Make your customer account" lead="Order eggs on your phone and collect them at the farm.">
      <form onSubmit={save} noValidate className="space-y-4">
        <AuthError>{otherError("name", "phone", "pin", "privacy")}</AuthError>
        <AuthField icon={User} name="name" label="Your name" autoComplete="name" value={name} onChange={setName} error={errorFor("name")} />
        <AuthField icon={Phone} name="phone" label="Phone number" type="tel" autoComplete="username" hint="You sign in with this number." value={phone} onChange={setPhone} error={errorFor("phone")} />
        <SecretField name="pin" label="Choose a PIN" inputMode="numeric" autoComplete="new-password" hint="6 numbers. Not your M-Pesa PIN." value={pin} onChange={(v) => setPin(v.replace(/\D/g, "").slice(0, 6))} error={errorFor("pin")} />
        <div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14.5px] leading-snug text-gray-700">
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} aria-invalid={!!privacyError} aria-describedby={privacyError ? "privacy-note" : undefined} className={`size-6 shrink-0 cursor-pointer accent-navy ${FOCUS}`} />
            <span>I have read the <Link to="/privacy" target="_blank" className={`rounded font-bold text-navy underline underline-offset-2 ${FOCUS}`}>privacy notice</Link></span>
          </label>
          {privacyError && <FieldError id="privacy-note">{privacyError}</FieldError>}
        </div>
        <AuthButton busy={busy} busyLabel="Making your account…">Make account</AuthButton>
      </form>
      <div className={`mt-4 border-t border-gray-200 pt-3 ${SMALL}`}>
        <p>Already have an account? <Link to={wanted ? signInPage(wanted) : "/login"} className={LINK}>Sign in</Link></p>
        <p>Work at the farm? The owner sets up your account.</p>
      </div>
    </AuthCard>
  );
}
