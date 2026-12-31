import { useState, type FormEvent } from "react";
import { customerSignInSchema } from "@shared/schemas";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import { useCustomer, type CustomerUser } from "@/context/session";
import { useSubmit } from "@/lib/useSubmit";
import { Link, Navigate } from "@/lib/router";
import { shopApi } from "@/services/api";
import HenCard from "./HenCard";
import PinField from "./PinField";
import { Soft, Title } from "./ui";

export default function SignIn() {
  const { user, signedIn } = useCustomer();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [typingPin, setTypingPin] = useState(false);
  const { busy, submit, errorFor, otherError } = useSubmit();
  if (user) return <Navigate to="/" replace />;
  const save = (e: FormEvent) => {
    e.preventDefault();
    void submit(customerSignInSchema, { phone, pin }, async (v) => signedIn((await shopApi.post<{ user: CustomerUser }>("/auth/login", v)).data.user));
  };
  return (
    <HenCard eyesShut={typingPin}>
      <Title>Sign in</Title>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField required label="Phone number" type="tel" autoComplete="username" placeholder="0712 345 678" value={phone} onChange={setPhone} error={errorFor("phone")} />
        <PinField label="Your 6-number PIN" value={pin} onChange={setPin} onTyping={setTypingPin} error={errorFor("pin")} />
        <FormError>{otherError("phone", "pin")}</FormError>
        <Submit busy={busy} busyLabel="Signing in…">Sign in</Submit>
      </form>
      <Soft>New here? <Link to="/signup" className="f-link">Make an account</Link></Soft>
      <Soft>Forgot your PIN? Call the farm.</Soft>
    </HenCard>
  );
}
