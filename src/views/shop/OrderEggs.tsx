import { useState } from "react";
import { MapPin, Phone } from "lucide-react";
import { NumberField } from "@/components/form/Fields";
import { Loaded } from "@/components/form/States";
import { useLoad } from "@/lib/useLoad";
import { shopApi } from "@/services/api";
import EggStack from "./EggStack";

type Offer = { pricePerCrate: number | null; business: { name: string; phone: string | null; location: string | null } };
const number = (n: number) => n.toLocaleString("en-KE");
const spaced = (phone: string) => phone.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");

/** The customer's first page: what eggs cost and how to get them. */
export default function OrderEggs() {
  const offer = useLoad<Offer>(shopApi, "/offer");
  const [typed, setCrates] = useState<number | null>(1);
  const crates = typed ?? 0;
  return (
    <div className="sh-home">
      <div className="sh-hero">
        <h1>Fresh eggs, straight from the farm</h1>
        <EggStack crates={crates} />
      </div>
      <section className="sh-card" aria-label="Eggs by the crate">
        <Loaded state={offer}>
          {({ pricePerCrate, business }) => (
            <>
              {pricePerCrate === null ? <p>Call the farm for today&apos;s price.</p> : (
                <>
                  <p className="sh-price"><b><small>KES</small> {number(pricePerCrate)}</b><span>for a crate of 30 eggs</span></p>
                  <NumberField label="How many crates?" value={typed} onChange={setCrates} min={1} />
                  <p className="sh-total" aria-live="polite"><span>{number(crates * 30)} eggs</span><b>KES {number(crates * pricePerCrate)}</b></p>
                </>
              )}
              {business.phone && <a className="f-btn f-btn-main f-btn-huge" href={`tel:${business.phone}`}><Phone size={22} aria-hidden="true" /> Call {spaced(business.phone)}</a>}
              <p className="sh-soon">You can&apos;t order or pay on this page yet. {business.phone ? "Call us and we'll sort it out." : "Come and see us at the farm."}</p>
              {business.location && <p className="sh-where"><MapPin size={20} aria-hidden="true" /> {business.location}</p>}
            </>
          )}
        </Loaded>
      </section>
    </div>
  );
}
