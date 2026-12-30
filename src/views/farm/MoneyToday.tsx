import { AlertTriangle, ArrowUpRight, HandCoins, PackageCheck, Receipt, Smartphone } from "lucide-react";
import { Task } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { kes } from "./flock-types";
import type { Waiting } from "./reports-types";

/* The money side of the dashboard. Only the owner and manager get it; the server refuses workers. */

const Open = ({ to, children }: { to: string; children: string }) => <Link to={to} className="f-btn">{children} <ArrowUpRight size={16} aria-hidden="true" /></Link>;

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
