import FarmMark from "@/components/FarmMark";
import { formatMoment } from "@shared/time";

export type InvoiceBusiness = { name: string; phone: string | null; location: string | null; kraPin?: string | null };
const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

/** The invoice as printed. Used by staff and by the customer it belongs to. It is not a KRA eTIMS tax invoice, and says so. */
export default function InvoicePaper({ business, number, at, name, phone, lines, discount, total, payments, stamp }: {
  business: InvoiceBusiness; number: string; at: string; name: string; phone?: string | null;
  lines: { what: string; n: number; each: number }[]; discount: number; total: number;
  payments: { method: "cash" | "mpesa"; amount: number; code: string | null }[]; stamp: "Paid" | "Not paid" | "Cancelled";
}) {
  return (
    <article className="iv" aria-label={`Invoice ${number}`}>
      <header>
        <div className="iv-from"><FarmMark size={64} /><p><b>{business.name}</b>{[business.location, business.phone, business.kraPin && `KRA PIN ${business.kraPin}`].filter(Boolean).map((x) => <span key={x}>{x}</span>)}</p></div>
        <div className="iv-no"><span>Invoice</span><b>{number}</b><em className={stamp === "Paid" ? "ok" : ""}>{stamp}</em></div>
      </header>
      <dl><div><dt>For</dt><dd>{name}{phone && <small>{phone}</small>}</dd></div><div><dt>Date</dt><dd>{formatMoment(at)}</dd></div></dl>
      <table>
        <thead><tr><th>Item</th><th>How many</th><th>Each</th><th>Amount</th></tr></thead>
        <tbody>
          {lines.map((l) => <tr key={l.what}><td>{l.what}</td><td>{l.n}</td><td>{l.each.toLocaleString("en-KE")}</td><td>{(l.n * l.each).toLocaleString("en-KE")}</td></tr>)}
          {discount > 0 && <tr><td colSpan={3}>Discount</td><td>− {discount.toLocaleString("en-KE")}</td></tr>}
        </tbody>
      </table>
      <p className="iv-total"><span>Total</span><b>{kes(total)}</b></p>
      {payments.map((p, i) => <p key={i} className="iv-paid"><span>{p.method === "cash" ? "Cash" : `M-Pesa ${p.code ?? ""}`}</span><span>{kes(p.amount)}</span></p>)}
      <footer>Thank you for buying from us. This is not a KRA eTIMS tax invoice.</footer>
    </article>
  );
}
