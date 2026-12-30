import { useState, type FormEvent } from "react";
import { CalendarClock, EggOff, Gift, Home, PackageMinus, type LucideIcon } from "lucide-react";
import { eggsOutSchema } from "@shared/schemas";
import { formatEggs } from "@shared/eggs";
import type { z } from "zod";
import EggsField, { eggsTyped, NO_EGGS } from "@/components/form/EggsField";
import { Choices, FormError, Submit, TextField } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { NoteField, useWhen, WhenField } from "@/components/form/When";
import { useStaff } from "@/context/session";
import { useSubmit } from "@/lib/useSubmit";
import { uuid } from "@/lib/uuid";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import type { EggsNow } from "./eggs-types";

type Kind = "broken" | "gift" | "home_use";
const OTHER = "Something else";
const KINDS: Record<Kind, { label: string; hint: string; ask: string; reasons: string[]; Icon: LucideIcon }> = {
  broken: { label: "Broken", hint: "In the store, or gone bad", ask: "What happened?", reasons: ["Dropped", "Found cracked", "Gone bad"], Icon: EggOff },
  gift: { label: "Given free", hint: "To family, friends, others", ask: "Why were they given?", reasons: ["Family", "Friend", "Visitor", "Church or community"], Icon: Gift },
  home_use: { label: "Home use", hint: "Eaten at the farm or home", ask: "What were they for?", reasons: ["Eaten at the farm", "Eaten at home"], Icon: Home },
};

/** Eggs that leave the store without being sold. */
export default function EggsOut({ eggs, onClose, onSaved }: { eggs: EggsNow; onClose: () => void; onSaved: () => void }) {
  const { user } = useStaff();
  const [id] = useState(uuid);
  const [kind, setKind] = useState<Kind | null>(null);
  const [amount, setAmount] = useState(NO_EGGS);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [recipient, setRecipient] = useState("");
  const [override, setOverride] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const when = useWhen();
  const { busy, submit, errorFor, otherError, clear } = useSubmit();

  if (!kind) {
    return (
      <Sheet icon={PackageMinus} title="Eggs out, not sold" onClose={onClose}>
        <div className="fa-tiles">
          {(Object.keys(KINDS) as Kind[]).map((k) => {
            const { Icon, label, hint } = KINDS[k];
            return <button key={k} type="button" className="fa-tile" onClick={() => setKind(k)}><span className={`fa-icon ${k}`}><Icon size={24} aria-hidden="true" /></span><b>{label}</b><small>{hint}</small></button>;
          })}
        </div>
      </Sheet>
    );
  }

  const { label, ask, reasons, Icon } = KINDS[kind];
  const total = eggsTyped(amount);
  const refused = errorFor("override");
  const insists = user?.role === "owner" && Boolean(refused || override);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const entry = {
      id, type: kind, eggs: total as number, reason: picked === OTHER ? typed : picked ?? "", note, happenedAt: when.moment(),
      ...(kind === "gift" && { recipient }), ...(override && { override }),
    } as z.input<typeof eggsOutSchema>;
    if (await submit(eggsOutSchema, entry, (v) => farmApi.post("/eggs/out", v))) {
      toast.success("Saved", `${label}: ${formatEggs(total ?? 0)}`);
      onSaved();
    }
  };

  return (
    <Sheet icon={Icon} title={label} onClose={onClose} about={`In the store now: ${formatEggs(eggs.stock)}`} onBack={() => { setKind(null); setPicked(null); clear(); }}>
      <form className="f-form" onSubmit={save} noValidate>
        <Section icon={Icon} title="How many, and why" step="The eggs" done={total !== null && Boolean(picked) && (kind !== "gift" || Boolean(recipient.trim()))}>
          <EggsField required few={kind !== "gift"} label="How many?" value={amount} onChange={setAmount} error={errorFor("eggs")} />
          {kind === "gift" && <TextField required label="Who got them?" placeholder="e.g. Mama Njeri" value={recipient} onChange={setRecipient} autoComplete="off" error={errorFor("recipient")} />}
          <Choices required label={ask} value={picked} options={[...reasons, OTHER].map((r) => ({ value: r, label: r }))} onChange={setPicked} error={picked === OTHER ? undefined : errorFor("reason")} />
          {picked === OTHER && <TextField required label="Say what" value={typed} onChange={setTyped} maxLength={100} error={errorFor("reason")} autoFocus />}
        </Section>
        <Section icon={CalendarClock} title="When" done="auto">
          <WhenField when={when} error={errorFor("happenedAt")} />
          <NoteField value={note} onChange={setNote} error={errorFor("note")} />
          {kind === "gift" && user?.role === "worker" && <p className="f-hint">The owner or manager will be asked to approve this.</p>}
        </Section>
        <FormError>{refused ?? otherError("eggs", "recipient", "reason", "happenedAt", "note")}</FormError>
        {insists && <TextField label="Record it anyway? Say why" hint="The stock will show below zero until someone counts." value={override} onChange={setOverride} />}
        <Submit busy={busy}>{total ? `Save ${formatEggs(total)}` : "Save"}</Submit>
      </form>
    </Sheet>
  );
}
