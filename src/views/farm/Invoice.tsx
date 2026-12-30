import { useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, MessageCircle, Printer, Undo2 } from "lucide-react";
import { formatEggs, splitEggs } from "@shared/eggs";
import { voidSaleSchema } from "@shared/schemas";
import { invoiceNo } from "@shared/sales";
import { formatMoment } from "@shared/time";
import { Choices, FormError, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import InvoicePaper, { type InvoiceBusiness } from "@/components/InvoicePaper";
import { Card } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { kes } from "./flock-types";
import { StatusPill } from "./parts";
import { METHODS, type Sale } from "./sales-types";

function GiveBack({ sale, onClose, onSaved }: { sale: Sale; onClose: () => void; onSaved: () => void }) {
  const [reason, setReason] = useState("");
  const [back, setBack] = useState<"yes" | "no" | null>(sale.collectedAt ? null : "yes");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(voidSaleSchema, { reason, eggsBack: back === null ? (undefined as unknown as boolean) : back === "yes" }, (v) => farmApi.post(`/sales/${sale.id}/void`, v))) {
      toast.success("Sale cancelled", `Give back ${kes(sale.total)}`);
      onSaved();
    }
  };
  return (
    <Sheet icon={Undo2} title="Cancel this sale" about={`${invoiceNo(sale.number)}, ${kes(sale.total)}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <p className="fa-note">You give back {sale.payments.map((p) => `${kes(p.amount)} ${p.method === "cash" ? "in cash" : "by M-Pesa"}`).join(" and ")}. The app doesn&apos;t send money: do that yourself. The sale stays in the history.</p>
        {sale.collectedAt && <Choices required label="Did the eggs come back?" value={back} onChange={setBack} options={[{ value: "yes", label: "Yes", hint: "They go into the store" }, { value: "no", label: "No" }]} error={errorFor("eggsBack")} />}
        <TextField required label="Why?" placeholder="e.g. Wrong number of trays" value={reason} onChange={setReason} error={errorFor("reason")} />
        <FormError>{otherError("reason", "eggsBack")}</FormError>
        <Submit busy={busy}>Give back {kes(sale.total)}</Submit>
      </form>
    </Sheet>
  );
}

/** One sale: its invoice to print or share, and what happened to it. */
export default function Invoice() {
  const { id } = useParams<{ id: string }>();
  const { user } = useStaff();
  const loaded = useLoad<{ sale: Sale; business: InvoiceBusiness }>(farmApi, `/sales/${id}`);
  const [undoing, setUndoing] = useState(false);
  return (
    <div className="fa fa-invoice">
      <h1 className="sr-only">Invoice</h1>
      <Link to="/farm/sales" className="fa-back"><ArrowLeft size={18} aria-hidden="true" /> All sales</Link>
      <Loaded state={loaded}>
        {({ sale: s, business }) => {
          const { trays, loose } = splitEggs(s.eggs);
          const text = [
            `${business.name}: invoice ${invoiceNo(s.number)}`, `${formatEggs(s.eggs)} for ${kes(s.total)}`,
            ...s.payments.map((p) => `Paid ${kes(p.amount)} by ${METHODS[p.method]}${p.code ? ` (${p.code})` : ""}`),
            `${formatMoment(s.paidAt ?? s.enteredAt)}`, "Thank you!", ...(business.phone ? [business.phone] : []),
          ].join("\n");
          const to = s.customerPhone ? `254${s.customerPhone.slice(1)}` : "";
          return (
            <div className="iv-grid">
              <InvoicePaper
                business={business} number={s.demo ? "Demo" : invoiceNo(s.number)} at={s.paidAt ?? s.enteredAt} name={s.customerName} phone={s.customerPhone}
                lines={[...(trays ? [{ what: "Tray of 30 eggs", n: trays, each: s.perCrate }] : []), ...(loose ? [{ what: "Loose egg", n: loose, each: s.perLooseEgg }] : [])]}
                discount={s.discount} total={s.total} payments={s.payments} stamp={s.status === "voided" ? "Cancelled" : s.paidAt ? "Paid" : "Not paid"}
              />
              <div className="fa-col iv-side">
                <Card title="Share">
                  <a className="f-btn f-btn-main" href={`https://wa.me/${to}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true" /> Send on WhatsApp</a>
                  <button type="button" className="f-btn" onClick={() => window.print()}><Printer size={18} aria-hidden="true" /> Print or save as PDF</button>
                </Card>
                <Card title="What happened" side={<StatusPill status={s.status} />}>
                  <dl className="fa-facts">
                    <div><dt>{s.channel === "online" ? "Ordered online" : "Sold"}</dt><dd>{formatMoment(s.happenedAt)}{s.enteredBy && <small>by {s.enteredBy}</small>}</dd></div>
                    {s.collectedAt && <div><dt>Handed over</dt><dd>{formatMoment(s.collectedAt)}{s.handedOverBy && <small>by {s.handedOverBy}</small>}</dd></div>}
                    {s.payments.filter((p) => p.method === "mpesa").map((p) => <div key={p.id}><dt>Code {p.code}</dt><dd>{p.verified ? `Checked${p.verified.by ? ` by ${p.verified.by}` : ""}` : "Not checked on the Till yet"}</dd></div>)}
                    {s.discount > 0 && <div><dt>Discount</dt><dd>{kes(s.discount)}<small>{s.discountReason}</small></dd></div>}
                    {s.overrideReason && <div><dt>More than was free</dt><dd>{s.overrideReason}</dd></div>}
                    {s.note && <div><dt>Note</dt><dd>{s.note}</dd></div>}
                    {s.ended && <div><dt>Cancelled</dt><dd>{formatMoment(s.ended.at)}<small>{s.ended.by && `${s.ended.by}: `}{s.ended.reason}</small></dd></div>}
                  </dl>
                  {user?.role === "owner" && s.paidAt && s.status !== "voided" && !s.demo && <button type="button" className="f-link" onClick={() => setUndoing(true)}>Cancel this sale and give the money back</button>}
                </Card>
              </div>
              {undoing && <GiveBack sale={s} onClose={() => setUndoing(false)} onSaved={() => { setUndoing(false); void loaded.reload(); }} />}
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}
