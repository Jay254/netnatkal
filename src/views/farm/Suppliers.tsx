import { useState, type FormEvent } from "react";
import { ChevronRight, HandCoins, Plus, Receipt, Truck } from "lucide-react";
import { supplierSchema } from "@shared/schemas";
import { FormError, Submit, TextField, Tick } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { Avatar } from "@/components/page/DataTable";
import { PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { Demo } from "./Badges";
import { kes } from "./flock-types";
import { Find, matches } from "./parts";
import type { Supplier } from "./stores-types";

function SupplierForm({ supplier, onClose, onSaved }: { supplier?: Supplier; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(supplier?.name ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [supplies, setSupplies] = useState(supplier?.supplies ?? "");
  const [note, setNote] = useState(supplier?.note ?? "");
  const [active, setActive] = useState(supplier?.active ?? true);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(supplierSchema, { name, phone, supplies, note, active }, (v) => (supplier ? farmApi.put(`/suppliers/${supplier.id}`, v) : farmApi.post("/suppliers", v)))) {
      toast.success("Saved", name);
      onSaved();
    }
  };
  return (
    <Sheet icon={Truck} title={supplier ? supplier.name : "Add a supplier"} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField required label="Name" placeholder="e.g. Kitale Feeds" value={name} onChange={setName} autoComplete="off" error={errorFor("name")} />
        <TextField half label="Phone (optional)" placeholder="0712 345 678" type="tel" value={phone} onChange={setPhone} autoComplete="off" error={errorFor("phone")} />
        <TextField half label="What they sell (optional)" value={supplies} onChange={setSupplies} placeholder="e.g. Layers mash, chick mash" error={errorFor("supplies")} />
        <TextField label="Note (optional)" placeholder="e.g. Delivers on Fridays" value={note} onChange={setNote} error={errorFor("note")} />
        {supplier && <Tick label="We still buy from them" checked={active} onChange={setActive} />}
        <FormError>{otherError("name", "phone", "supplies", "note")}</FormError>
        <Submit busy={busy} about={name}>Save supplier</Submit>
      </form>
    </Sheet>
  );
}

export default function Suppliers() {
  const list = useLoad<{ suppliers: Supplier[] }>(farmApi, "/suppliers");
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<{ supplier?: Supplier } | null>(null);
  return (
    <div className="fa">
      <PageHeader title="Suppliers" subtitle="Who the farm buys from, and what is still to pay." actions={<button type="button" className="f-btn f-btn-main" onClick={() => setOpen({})}><Plus size={19} aria-hidden="true" /> Add a supplier</button>} />
      <Loaded state={list}>
        {({ suppliers }) => {
          const shown = suppliers.filter((s) => matches(find, s.name, s.phone, s.supplies));
          const owed = suppliers.reduce((n, s) => n + s.owed, 0);
          return (
            <>
              <StatTiles cols={3}>
                <StatTile label="Suppliers" icon={Truck} tone="green" value={suppliers.filter((s) => s.active).length} />
                <StatTile label="Bills to pay" icon={Receipt} tone={owed ? "gold" : "green"} value={kes(owed)} />
                <StatTile label="Paid so far" icon={HandCoins} tone="teal" value={kes(suppliers.reduce((n, s) => n + s.paid, 0))} />
              </StatTiles>
              <div className="dt fa-people">
                <Find value={find} onChange={setFind} placeholder="Find a supplier" />
                {shown.length === 0 ? <Blank icon={Truck} title={find ? "Nobody found" : "No suppliers yet"} /> : (
                  <table>
                    <thead><tr><th>Supplier</th><th className="hide-sm">Sells</th><th className="hide-sm">Orders</th><th className="num hide-sm">Paid</th><th className="num">To pay</th><th className="act hide-sm"><span className="sr-only">Open</span></th></tr></thead>
                    <tbody>
                      {shown.map((s) => (
                        <tr key={s.id} className={s.active ? "" : "off"}>
                          <td><div className="dt-person"><Avatar name={s.name} /><div><button type="button" onClick={() => setOpen({ supplier: s })}>{s.name}</button><span>{s.phone ?? "No phone"}</span>{s.demo && <Demo />}</div></div></td>
                          <td className="hide-sm">{s.supplies ?? "-"}</td><td className="hide-sm">{s.orders}</td>
                          <td className="num hide-sm">{kes(s.paid)}</td><td className="num dt-amount">{s.owed ? kes(s.owed) : "-"}</td>
                          <td className="act hide-sm"><ChevronRight size={18} aria-hidden="true" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          );
        }}
      </Loaded>
      {open && <SupplierForm supplier={open.supplier} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void list.reload(); }} />}
    </div>
  );
}
