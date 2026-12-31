import { useState, type FormEvent } from "react";
import { signUpSchema } from "@shared/schemas";
import { FormError, Submit, TextField, Tick } from "@/components/form/Fields";
import { useCustomer, type CustomerUser } from "@/context/session";
import { useSubmit } from "@/lib/useSubmit";
import { Link, Navigate } from "@/lib/router";
import { shopApi } from "@/services/api";
import HenCard from "./HenCard";
import PinField from "./PinField";
import { Soft, Title } from "./ui";

export default function SignUp() {
  const { user, signedIn } = useCustomer();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [typingPin, setTypingPin] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const { busy, submit, errorFor, otherError } = useSubmit();
  if (user) return <Navigate to="/" replace />;
  const save = (e: FormEvent) => {
    e.preventDefault();
    void submit(signUpSchema, { name, phone, pin, privacy: privacy as true }, async (v) => signedIn((await shopApi.post<{ user: CustomerUser }>("/auth/signup", v)).data.user));
  };
  return (
    <HenCard eyesShut={typingPin}>
      <Title>Make an account</Title>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField required label="Your name" autoComplete="name" value={name} onChange={setName} error={errorFor("name")} />
        <TextField required label="Phone number" type="tel" autoComplete="username" placeholder="0712 345 678" hint="You sign in with this number." value={phone} onChange={setPhone} error={errorFor("phone")} />
        <PinField label="Choose a PIN" hint="6 numbers. Not your M-Pesa PIN." isNew value={pin} onChange={setPin} onTyping={setTypingPin} error={errorFor("pin")} />
        <Tick label={<>I have read the <Link to="/privacy" target="_blank" className="f-link">privacy notice</Link></>} checked={privacy} onChange={setPrivacy} error={errorFor("privacy")} />
        <FormError>{otherError("name", "phone", "pin", "privacy")}</FormError>
        <Submit busy={busy} busyLabel="Making your account…">Make account</Submit>
      </form>
      <Soft>Already have one? <Link to="/signin" className="f-link">Sign in</Link></Soft>
    </HenCard>
  );
}
