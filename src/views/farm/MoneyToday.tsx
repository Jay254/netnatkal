import { useState } from "react";
import { AlertTriangle, ArrowUpRight, Banknote, HandCoins, PackageCheck, Receipt, ShoppingBasket, Smartphone, TrendingUp } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { addDays, farmDay } from "@shared/time";
import { Loaded } from "@/components/form/States";
import BarChart from "@/components/page/BarChart";
import { Card, Segmented, StatTile, Task } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { kes } from "./flock-types";
import { dayLabel } from "./parts";
import { moneyIn, type Report, type Waiting } from "./reports-types";

/* The money side of the first page. Only the owner and manager get it; the server refuses workers. */

const Open = ({ to, children }: { to: string; children: string }) => <Link to={to} className="f-btn">{children} <ArrowUpRight size={16} aria-hidden="true" /></Link>;

export function SoldTile() {
  const report = useLoad<Report>(farmApi, "/reports");
  const r = report.data;
  return <StatTile label="Sold today" icon={ShoppingBasket} tone="green" value={r ? kes(r.money.income) : "-"} hint={r ? `${r.sales.count} ${r.sales.count === 1 ? "sale" : "sales"}, ${formatEggs(r.sales.eggs)}` : report.error || "Loading"} />;
}

/** Tasks for the "Needs attention" card; an empty list when nothing waits. */
export function moneyTasks(w: Waiting | null) {
  if (!w) return [];
  return [
    w.codes > 0 && <Task key="codes" icon={Smartphone} tone="navy" title="Online payments to check" count={w.codes} text="Customers typed in an M-Pesa code and wait for their eggs."><Open to="/farm/orders">Check</Open></Task>,
    w.orders > 0 && <Task key="orders" icon={PackageCheck} tone="gold" title="Paid orders to hand over" count={w.orders} text={w.oldOrders ? `${w.oldOrders} paid more than 3 days ago. Call the customer.` : "The eggs are paid for and still in the store."}><Open to="/farm/orders">Open orders</Open></Task>,
    w.uncheckedPayments > 0 && <Task key="till" icon={HandCoins} tone="teal" title="M-Pesa codes to compare" count={w.uncheckedPayments} text={`${kes(w.uncheckedAmount)} typed in at the counter, not compared with the Till yet.`}><Open to="/farm/sales">Compare</Open></Task>,
    w.bills > 0 && <Task key="bills" icon={Receipt} tone="gold" title="Supplier bills to pay" count={w.bills} text={`${kes(w.owed)} for goods that already came.`}><Open to="/farm/buying">Open buying</Open></Task>,
    w.low.length > 0 && <Task key="low" icon={AlertTriangle} tone="red" title="Supplies running low" count={w.low.length} text={`${w.low.join(", ")}.`}><Open to="/farm/stores">Check stores</Open></Task>,
  ].filter(Boolean);
}

/** Owner only: how selling went lately, as on SmartPOS's dashboard. */
export function MoneyChart() {
  const [days, setDays] = useState<"7" | "14" | "30">("14");
  const today = farmDay();
  const report = useLoad<Report>(farmApi, `/reports?from=${addDays(today, 1 - Number(days))}&to=${today}`);
  return (
    <Card title="Money in" sub="Cash and M-Pesa from selling eggs" side={<Segmented label="How many days" value={days} onChange={setDays} options={[{ value: "7", label: "7 days" }, { value: "14", label: "14 days" }, { value: "30", label: "30 days" }]} />}>
      <Loaded state={report}>
        {(r) => (
          <>
            <BarChart label="Money in each day" bars={r.days.map((d) => ({ key: d.day, label: dayLabel(d.day), title: dayLabel(d.day, { weekday: "long", day: "numeric", month: "long" }), value: moneyIn(d) }))} format={kes} />
            <div className="bc-kpis">
              <p><span><TrendingUp size={14} aria-hidden="true" /> In all</span><b>{kes(r.money.income)}</b></p>
              <p><span><Banknote size={14} aria-hidden="true" /> Cash</span><b>{kes(r.money.cash)}</b></p>
              <p><span><Smartphone size={14} aria-hidden="true" /> M-Pesa</span><b>{kes(r.money.mpesa)}</b></p>
              <p><span><Receipt size={14} aria-hidden="true" /> Spent</span><b>{kes(r.money.spent)}</b></p>
            </div>
            <Link to="/farm/reports" className="fa-card-link">Open reports <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </>
        )}
      </Loaded>
    </Card>
  );
}
