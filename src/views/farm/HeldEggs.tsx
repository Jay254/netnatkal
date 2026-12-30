import { useState, type FormEvent } from "react";
import { AlertTriangle, PackageX } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { heldEggsSchema } from "@shared/schemas";
import { formatDay } from "@shared/time";
import EggsField, { eggsTyped, NO_EGGS } from "@/components/form/EggsField";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { WhenField, useWhen } from "@/components/form/When";
import { Card } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import type { Hold } from "./health-types";

type Action = "thrown_away" | "released";

function HeldForm({ action, held, onClose, onSaved }: { action: Action; held: number; onClose: () => void; onSaved: () => void }) {
  const [id] = useState(uuid);
  const [eggs, setEggs] = useState(NO_EGGS);
  const [reason, setReason] = useState("");
  const when = useWhen();
  const { busy, submit, errorFor, otherError } = useSubmit();
  const release = action === "released";
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(heldEggsSchema, { id, action, eggs: eggsTyped(eggs) as number, reason, happenedAt: when.moment() }, (v) => farmApi.post("/eggs/held", v))) {
      toast.success(release ? "Back in the store" : "Saved", formatEggs(eggsTyped(eggs) ?? 0));
      onSaved();
    }
  };
  return (
    <Sheet icon={PackageX} title={release ? "Put held eggs back for sale" : "Held eggs thrown away"} about={`${formatEggs(held)} are held`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        {release && <p className="fa-notice"><AlertTriangle size={20} aria-hidden="true" /> <span>These eggs may hold traces of medicine. Ask your vet before people eat them. Your name and reason stay in the record.</span></p>}
        <EggsField required label="How many?" value={eggs} onChange={setEggs} error={errorFor("eggs")} />
        <TextField required label={release ? "Why are they safe to sell?" : "What happened to them?"} value={reason} onChange={setReason} maxLength={300} error={errorFor("reason")} />
        <WhenField when={when} error={errorFor("happenedAt")} />
        <FormError>{otherError("eggs", "reason", "happenedAt")}</FormError>
        <Submit busy={busy}>{release ? "Put back for sale" : "Save"}</Submit>
      </form>
    </Sheet>
  );
}

export const holdText = (h: Hold) => `${h.product}, ${h.group}: ${h.until ? `until ${formatDay(h.until)}` : "until the owner enters the withdrawal days"}`;

/** Eggs that can't be sold because of a medicine, and what is wearing off. Nothing at all when there is neither. */
export default function HeldEggs({ held, holds, onChanged }: { held: number; holds: Hold[]; onChanged: () => void }) {
  const { user } = useStaff();
  const [open, setOpen] = useState<Action | null>(null);
  if (!held && !holds.length) return null;
  return (
    <Card title="Held eggs" sub="Not for sale while a medicine wears off">
      <p className="fa-big">{formatEggs(held)}</p>
      {holds.length ? <ul className="fa-rows">{holds.map((h) => <li key={h.id}><span>{holdText(h)}<small>{h.eggsApart ? "Only this group's eggs, kept apart" : h.lays ? "Eggs counted together are all held" : "These birds don't lay yet"}</small></span></li>)}</ul>
        : <p className="fa-note">No medicine is wearing off now, but these eggs were laid while one was.</p>}
      {held > 0 && user?.role !== "worker" && (
        <div className="f-actions">
          <button type="button" className="f-btn" onClick={() => setOpen("thrown_away")}>Thrown away</button>
          {user?.role === "owner" && <button type="button" className="f-btn" onClick={() => setOpen("released")}>Put back for sale</button>}
        </div>
      )}
      {open && <HeldForm action={open} held={held} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); onChanged(); }} />}
    </Card>
  );
}
