import { useState, type FormEvent } from "react";
import { reasonSchema } from "@shared/schemas";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import { useStaff } from "@/context/session";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";

/** Cancels a wrong entry with a reason. `url` takes `{ reason }`, and `{ override }` where the owner may insist. */
export default function CancelEntry({ url, onDone }: { url: string; onDone: () => void }) {
  const { user } = useStaff();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [override, setOverride] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const refused = errorFor("override");
  const insists = user?.role === "owner" && Boolean(refused || override);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(reasonSchema, { reason }, (v) => farmApi.post(url, override ? { ...v, override } : v))) {
      toast.success("Entry cancelled");
      onDone();
    }
  };
  if (!open) return <button type="button" className="f-link" onClick={() => setOpen(true)}>Entered by mistake?</button>;
  return (
    <form className="f-form f-inset" onSubmit={save} noValidate>
      <TextField required label="Why cancel this entry?" hint="It stays in the history, crossed out." value={reason} onChange={setReason} error={errorFor("reason")} autoFocus />
      <FormError>{refused ?? otherError("reason")}</FormError>
      {insists && <TextField label="Cancel it anyway? Say why" value={override} onChange={setOverride} />}
      <div className="f-actions"><button type="button" className="f-btn" onClick={() => setOpen(false)}>Keep it</button><Submit busy={busy} alone>Cancel entry</Submit></div>
    </form>
  );
}
