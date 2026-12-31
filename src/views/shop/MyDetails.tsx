import { useState, type FormEvent } from "react";
import { changePinSchema, customerDetailsSchema } from "@shared/schemas";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import { useCustomer, type CustomerUser } from "@/context/session";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, shopApi } from "@/services/api";
import { toast } from "@/services/toast";
import PinField from "./PinField";
import SignedIn from "./SignedIn";
import { Heading, ShopCard, Soft, Title } from "./ui";

function NameForm({ user }: { user: CustomerUser }) {
  const { signedIn } = useCustomer();
  const [name, setName] = useState(user.name);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(customerDetailsSchema, { name }, async (v) => signedIn((await shopApi.put<{ user: CustomerUser }>("/me", v)).data.user))) toast.success("Saved");
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <TextField required label="Your name" autoComplete="name" value={name} onChange={setName} error={errorFor("name")} />
      <FormError>{otherError("name")}</FormError>
      <Submit busy={busy}>Save name</Submit>
    </form>
  );
}

function PinForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(changePinSchema, { current, next }, (v) => shopApi.post("/me/pin", v))) {
      setCurrent("");
      setNext("");
      toast.success("PIN changed");
    }
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <PinField label="PIN you use now" value={current} onChange={setCurrent} error={errorFor("current")} />
      <PinField label="New PIN" hint="6 numbers. Not your M-Pesa PIN." isNew value={next} onChange={setNext} error={errorFor("next")} />
      <FormError>{otherError("current", "next")}</FormError>
      <Submit busy={busy}>Change PIN</Submit>
    </form>
  );
}

export default function MyDetails() {
  const { signOut } = useCustomer();
  return (
    <SignedIn>{(user) => <>
      <ShopCard><Title>Your details</Title><Soft>Phone: <b>{user.phone}</b></Soft><NameForm user={user} /></ShopCard>
      <ShopCard><Heading>Change your PIN</Heading><PinForm /></ShopCard>
      <button type="button" className="f-btn" onClick={() => signOut().catch((err) => toast.error(errorMessage(err)))}>Sign out</button>
    </>}</SignedIn>
  );
}
