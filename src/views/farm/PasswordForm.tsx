import { useState, type FormEvent } from "react";
import { changePasswordSchema, MIN_PASSWORD } from "@shared/schemas";
import { FormError, Submit, TextField, Tick } from "@/components/form/Fields";
import { useStaff, type StaffUser } from "@/context/session";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";

/** Change your own password. Other phones signed in to this account are signed out. */
export default function PasswordForm({ currentLabel = "Current password", onDone }: { currentLabel?: string; onDone?: () => void }) {
  const { user, signedIn } = useStaff();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [show, setShow] = useState(false);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const type = show ? "text" : "password";
  const save = async (e: FormEvent) => {
    e.preventDefault();
    let updated: StaffUser | undefined;
    if (await submit(changePasswordSchema, { current, next }, async (v) => { updated = (await farmApi.post<{ user: StaffUser }>("/auth/password", v)).data.user; })) {
      setCurrent("");
      setNext("");
      toast.success("Password changed");
      if (updated) signedIn(updated);
      onDone?.();
    }
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <input type="hidden" autoComplete="username" value={user?.email ?? user?.phone ?? ""} readOnly />
      <TextField required label={currentLabel} type={type} autoComplete="current-password" autoCapitalize="none" value={current} onChange={setCurrent} error={errorFor("current")} />
      <TextField required label="New password" type={type} autoComplete="new-password" autoCapitalize="none" value={next} onChange={setNext} hint={`At least ${MIN_PASSWORD} characters.`} error={errorFor("next")} />
      <Tick label="Show passwords" checked={show} onChange={setShow} />
      <FormError>{otherError("current", "next")}</FormError>
      <Submit busy={busy}>Change password</Submit>
    </form>
  );
}
