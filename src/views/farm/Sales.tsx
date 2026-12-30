import { useDeferredValue, useState } from "react";
import { BadgeCheck, Banknote, FileText, Smartphone, TrendingUp } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { invoiceNo } from "@shared/sales";
import { formatMoment } from "@shared/time";
import { Blank, Loaded } from "@/components/form/States";
import { Card, PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import CashBox from "./CashBox";
import { kes } from "./flock-types";
import { DayRange, Find, StatusPill, useDays } from "./parts";
import { paidWith, type Sale } from "./sales-types";

type ToCheck = { id: string; saleId: string; number: number | null; customerName: string; amount: number; code: string; receivedAt: string };
type List = { sales: Sale[]; toCheck: ToCheck[] };

/** M-Pesa codes typed in at the counter. The owner compares them with the Till's own statement. */
function CheckCodes({ list, onDone }: { list: ToCheck[]; onDone: () => void }) {
  const { user } = useStaff();
  const [busy, setBusy] = useState<string | null>(null);
  if (!list.length) return null;
  const verify = async (p: ToCheck) => {
    setBusy(p.id);
    try {
      await farmApi.post(`/sales/payments/${p.id}/verify`);
      toast.success("Checked", `${p.code}: ${kes(p.amount)}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
    onDone();
    setBusy(null);
  };
  return (
    <Card title="M-Pesa codes to check" sub="Typed in by hand. Compare each with the Till's messages or statement.">
      <ul className="fa-rows">
        {list.map((p) => (
          <li key={p.id}><span><b className="dt-mono">{p.code}</b><small>{kes(p.amount)}, <Link to={`/farm/sales/${p.saleId}`}>{p.customerName}</Link>, {formatMoment(p.receivedAt)}</small></span>
            {user?.role === "owner" ? <button type="button" className="f-btn" disabled={busy === p.id} onClick={() => void verify(p)}><BadgeCheck size={18} aria-hidden="true" /> It is there</button> : <span className="pill pill-amber">Owner checks</span>}</li>
        ))}
      </ul>
    </Card>
  );
}

/** Every paid sale and its invoice: SmartPOS's Collections, Receipts and Invoices in one list. */
export default function Sales() {
  const range = useDays("30");
  const [find, setFind] = useState("");
  const asked = useDeferredValue(find.trim());
  const list = useLoad<List>(farmApi, asked.length > 1 ? `/sales?find=${encodeURIComponent(asked)}` : `/sales?from=${range.days.from}&to=${range.days.to}`);
  return (
    <div className="fa">
      <PageHeader title="Sales and invoices" subtitle="Every sale that was paid, with its invoice, and the cash box." actions={<Link to="/farm/sell" className="f-btn f-btn-main">Sell eggs</Link>} />
      <CashBox />
      <DayRange state={range} />
      <Loaded state={list}>
        {({ sales, toCheck }) => {
          const standing = sales.filter((s) => s.status !== "voided");
          const sum = (method: "cash" | "mpesa") => standing.flatMap((s) => s.payments).reduce((n, p) => n + (p.method === method ? p.amount : 0), 0);
          return (
            <>
              <StatTiles cols={4}>
                <StatTile label="Sold for" icon={TrendingUp} tone="green" value={kes(standing.reduce((n, s) => n + s.total, 0))} hint={`${standing.length} ${standing.length === 1 ? "sale" : "sales"}`} />
                <StatTile label="Eggs" icon={FileText} tone="gold" value={formatEggs(standing.reduce((n, s) => n + s.eggs, 0))} />
                <StatTile label="Cash" icon={Banknote} tone="teal" value={kes(sum("cash"))} />
                <StatTile label="M-Pesa" icon={Smartphone} tone="navy" value={kes(sum("mpesa"))} />
              </StatTiles>
              <CheckCodes list={toCheck} onDone={() => void list.reload()} />
              <div className="dt fa-people">
                <Find value={find} onChange={setFind} placeholder="Find a name, phone, invoice or M-Pesa code" />
                {sales.length === 0 ? <Blank icon={FileText} title={asked ? "Nothing found" : "No sales in these days"} /> : (
                  <table>
                    <thead><tr><th>Sale</th><th className="hide-sm">Eggs</th><th className="hide-sm">Paid with</th><th className="hide-sm">Status</th><th className="num">Amount</th></tr></thead>
                    <tbody>
                      {sales.map((s) => (
                        <tr key={s.id} className={s.status === "voided" ? "off" : ""}>
                          <td><Link to={`/farm/sales/${s.id}`} className="fa-open">{s.customerName}</Link><span className="fa-sub">{s.demo ? "Demo" : invoiceNo(s.number)}, {formatMoment(s.paidAt!)}</span><span className="fa-sub show-sm">{formatEggs(s.eggs)}, {paidWith(s)}</span>{s.status !== "collected" && <span className="show-sm"><StatusPill status={s.status} /></span>}</td>
                          <td className="hide-sm">{formatEggs(s.eggs)}</td>
                          <td className="hide-sm">{paidWith(s)}</td>
                          <td className="hide-sm"><StatusPill status={s.status} /></td>
                          <td className="num dt-amount">{kes(s.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              {sales.length === 500 && <p className="fa-note">Showing the newest 500. Choose fewer days to see the rest.</p>}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
