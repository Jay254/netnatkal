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
    w.codes > 0 && <Task key="codes" icon={Smartphone} tone="navy" title={`M-Pesa codes to check: ${w.codes}`}><Open to="/farm/orders">Check</Open></Task>,
    w.orders > 0 && <Task key="orders" icon={PackageCheck} tone="gold" title={`Paid orders to hand over: ${w.orders}`} text={w.oldOrders ? `Paid over 3 days ago: ${w.oldOrders}` : undefined}><Open to="/farm/orders">Open orders</Open></Task>,
    w.uncheckedPayments > 0 && <Task key="till" icon={HandCoins} tone="teal" title={`Not compared with Till: ${w.uncheckedPayments}`} text={kes(w.uncheckedAmount)}><Open to="/farm/sales">Compare</Open></Task>,
    w.bills > 0 && <Task key="bills" icon={Receipt} tone="gold" title={`Unpaid supplier bills: ${w.bills}`} text={kes(w.owed)}><Open to="/farm/buying">Open buying</Open></Task>,
    w.low.length > 0 && <Task key="low" icon={AlertTriangle} tone="red" title={`Low stock: ${w.low.join(", ")}`}><Open to="/farm/stores">Check stores</Open></Task>,
  ].filter(Boolean);
}
