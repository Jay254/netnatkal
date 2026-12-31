import { ChevronRight } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { formatDay } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { shopApi } from "@/services/api";
import { SAYS, type ShopOrder } from "./orders-types";
import SignedIn from "./SignedIn";
import { ShopCard, Soft, Title } from "./ui";

function List() {
  const list = useLoad<{ orders: ShopOrder[] }>(shopApi, "/orders");
  return (
    <ShopCard>
      <Title>My orders</Title>
      <Loaded state={list}>
        {({ orders }) => orders.length === 0 ? <Soft>You haven&apos;t ordered yet.</Soft> : (
          <ul>
            {orders.map((o) => (
              <li key={o.id} className="border-t border-shop-line"><Link to={`/orders/${o.id}`} className="flex items-center justify-between gap-3 py-3.5"><span><b className="block text-lg leading-snug">{formatEggs(o.eggs)}</b><small className="mb-2 mt-0.5 block text-[15px] text-shop-brown">{formatDay(o.orderedAt)}, KES {o.total.toLocaleString("en-KE")}</small><em className={`pill not-italic ${SAYS[o.status].pill}`}>{SAYS[o.status].title}</em></span><ChevronRight size={22} aria-hidden="true" className="shrink-0" /></Link></li>
            ))}
          </ul>
        )}
      </Loaded>
      <Link to="/" className="f-btn f-btn-main">Order eggs</Link>
    </ShopCard>
  );
}

export default function MyOrders() {
  return <SignedIn>{() => <List />}</SignedIn>;
}
