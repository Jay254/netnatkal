import { ChevronRight } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { formatDay } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { shopApi } from "@/services/api";
import { SAYS, type ShopOrder } from "./orders-types";
import SignedIn from "./SignedIn";

function List() {
  const list = useLoad<{ orders: ShopOrder[] }>(shopApi, "/orders");
  return (
    <section className="sh-card">
      <h1>My orders</h1>
      <Loaded state={list}>
        {({ orders }) => orders.length === 0 ? <p className="sh-alt">You haven&apos;t ordered yet.</p> : (
          <ul className="sh-orders">
            {orders.map((o) => (
              <li key={o.id}><Link to={`/orders/${o.id}`}><span><b>{formatEggs(o.eggs)}</b><small>{formatDay(o.orderedAt)}, KES {o.total.toLocaleString("en-KE")}</small><em className={`pill ${SAYS[o.status].pill}`}>{SAYS[o.status].title}</em></span><ChevronRight size={22} aria-hidden="true" /></Link></li>
            ))}
          </ul>
        )}
      </Loaded>
      <Link to="/" className="f-btn f-btn-main">Order eggs</Link>
    </section>
  );
}

export default function MyOrders() {
  return <SignedIn>{() => <List />}</SignedIn>;
}
