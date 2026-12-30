import { useState, type FormEvent } from "react";
import { Gift } from "lucide-react";
import { giftAnswerSchema } from "@shared/schemas";
import { formatEggs } from "@shared/eggs";
import { formatMoment } from "@shared/time";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { Demo } from "./Badges";
import type { EggEntry } from "./eggs-types";
import { kes } from "./flock-types";

function Answer({ gift, onDone }: { gift: EggEntry; onDone: () => void }) {
  const [refusing, setRefusing] = useState(false);
  const [note, setNote] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const send = async (approved: boolean) => {
    const answer = approved ? { approved: true as const } : { approved: false as const, note };
    if (await submit(giftAnswerSchema, answer, (v) => farmApi.post(`/eggs/${gift.id}/approval`, v))) {
      toast.success(approved ? "Gift approved" : "Marked as not approved");
      onDone();
    }
  };
  return (
    <li>
      <p><b>{formatEggs(-gift.eggs!)} to {gift.gift!.recipient}</b> {gift.demo && <Demo />}</p>
      <p className="fa-note">{gift.reason}{gift.gift!.value != null && `, worth ${kes(gift.gift!.value)}`}. Entered by {gift.enteredBy}, {formatMoment(gift.happenedAt)}{gift.note && `. “${gift.note}”`}</p>
      {refusing ? (
        <form className="f-form f-inset" onSubmit={(e: FormEvent) => { e.preventDefault(); void send(false); }} noValidate>
          <TextField label="Why not?" hint="The eggs stay out of the stock. If they never left, cancel the entry on the Eggs collection page instead." value={note} onChange={setNote} error={errorFor("note")} autoFocus />
          <FormError>{otherError("note")}</FormError>
          <div className="f-actions"><button type="button" className="f-btn" onClick={() => setRefusing(false)}>Back</button><Submit busy={busy}>Not approved</Submit></div>
        </form>
      ) : (
        <>
          <FormError>{otherError()}</FormError>
          <div className="f-actions">
            <button type="button" className="f-btn" onClick={() => setRefusing(true)}>Not approved</button>
            <button type="button" className="f-btn f-btn-main" disabled={busy} onClick={() => void send(true)}>Approve</button>
          </div>
        </>
      )}
    </li>
  );
}

/** Gifts recorded by workers, for the owner or manager to answer. Nothing shows when there are none. */
export default function GiftsWaiting({ gifts, onDone }: { gifts: EggEntry[]; onDone: () => void }) {
  if (gifts.length === 0) return null;
  return (
    <section className="fa-card" aria-label="Gifts to approve">
      <header className="fa-card-head"><span className="fa-icon gift"><Gift size={21} aria-hidden="true" /></span><h2>Gifts to approve</h2><span className="fa-count tone-gold">{gifts.length}</span></header>
      <ul className="fa-asks">{gifts.map((g) => <Answer key={g.id} gift={g} onDone={onDone} />)}</ul>
    </section>
  );
}
