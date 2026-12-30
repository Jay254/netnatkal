import { useState, type FormEvent } from "react";
import { ChevronRight, KeyRound, Smartphone, TrendingUp, UserPlus, UserSquare2, Users } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { CUSTOMER_TYPES, customerSchema, resetPinSchema, type CustomerKind } from "@shared/schemas";
import { invoiceNo, orderRef } from "@shared/sales";
import { formatDay } from "@shared/time";
import { Choices, FormError, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { Avatar } from "@/components/page/DataTable";
import { PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { Demo } from "./Badges";
import { kes } from "./flock-types";
import { Find, matches, StatusPill } from "./parts";
import { BUYER_TYPES, type Sale } from "./sales-types";

type Customer = { id: string; name: string; phone: string | null; type: CustomerKind; demo: boolean; hasAccount: boolean; sales: number; eggs: number; spent: number; lastAt: string | null };
type Open = { what: "form" | "pin" | "see"; customer?: Customer };

function CustomerForm({ customer, onClose, onSaved }: { customer?: Customer; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [type, setType] = useState<CustomerKind>(customer?.type ?? "individual");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(customerSchema, { name, phone, type }, (v) => (customer ? farmApi.put(`/customers/${customer.id}`, v) : farmApi.post("/customers", v)))) {
      toast.success("Saved", name);
      onSaved();
    }
  };
  return (
    <Sheet icon={UserSquare2} title={customer ? `Change ${customer.name}` : "Add a customer"} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField required half label="Name" placeholder="e.g. Hotel Rift Valley" value={name} onChange={setName} autoComplete="off" error={errorFor("name")} />
        <TextField half label="Phone (optional)" placeholder="0712 345 678" type="tel" value={phone} onChange={setPhone} autoComplete="off" disabled={customer?.hasAccount} hint={customer?.hasAccount ? "They sign in with this number, so it stays." : undefined} error={errorFor("phone")} />
        <Choices required label="What kind of buyer?" value={type} onChange={setType} options={CUSTOMER_TYPES.map((t) => ({ value: t, label: BUYER_TYPES[t] }))} />
        <FormError>{otherError("name", "phone")}</FormError>
        <Submit busy={busy} about={name}>Save customer</Submit>
      </form>
    </Sheet>
  );
}

function PinForm({ customer, onClose, onSaved }: { customer: Customer; onClose: () => void; onSaved: () => void }) {
  const [pin, setPin] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(resetPinSchema, { pin }, (v) => farmApi.post(`/customers/${customer.id}/pin`, v))) {
      toast.success("New PIN set", "Tell them to change it after signing in.");
      onSaved();
    }
  };
  return (
    <Sheet icon={KeyRound} title={`New PIN for ${customer.name}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <p className="fa-notice"><Smartphone size={20} aria-hidden="true" /> <span>Make sure it is really them: call back the number {customer.phone}, or see them in person.</span></p>
        <TextField required label="New PIN" hint="6 numbers" inputMode="numeric" maxLength={6} autoComplete="off" value={pin} onChange={setPin} error={errorFor("pin")} />
        <FormError>{otherError("pin")}</FormError>
        <Submit busy={busy}>Set the PIN</Submit>
      </form>
    </Sheet>
  );
}

function See({ customer: c, onClose, onOpen }: { customer: Customer; onClose: () => void; onOpen: (what: "form" | "pin") => void }) {
  const history = useLoad<{ sales: Sale[] }>(farmApi, `/customers/${c.id}`);
  return (
    <Sheet icon={UserSquare2} title={c.name} about={[BUYER_TYPES[c.type], c.phone].filter(Boolean).join(", ")} onClose={onClose}>
      <div className="f-form">
        <div className="f-actions">
          {c.phone && <a className="f-btn" href={`tel:${c.phone}`}>Call</a>}
          <button type="button" className="f-btn" onClick={() => onOpen("form")}>Change details</button>
          {c.hasAccount && <button type="button" className="f-btn" onClick={() => onOpen("pin")}>New PIN</button>}
        </div>
        <Loaded state={history}>
          {({ sales }) => sales.length === 0 ? <p className="fa-note">Nothing bought yet.</p> : (
            <ul className="fa-rows">{sales.map((s) => <li key={s.id}><span><Link to={`/farm/sales/${s.id}`} className="f-link">{s.demo ? "Demo" : s.number === null ? orderRef(s.id) : invoiceNo(s.number)}</Link><small>{formatDay(s.paidAt ?? s.enteredAt)}, {formatEggs(s.eggs)}</small></span>{s.status === "collected" ? <b>{kes(s.total)}</b> : <StatusPill status={s.status} />}</li>)}</ul>
          )}
        </Loaded>
      </div>
    </Sheet>
  );
}

/** Buyers: people who signed up online and those staff add. */
export default function Customers() {
  const list = useLoad<{ customers: Customer[] }>(farmApi, "/customers");
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const saved = () => { close(); void list.reload(); };
  return (
    <div className="fa">
      <PageHeader title="Customers" subtitle="Who buys, how much, and how often." actions={<button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ what: "form" })}><UserPlus size={19} aria-hidden="true" /> Add a customer</button>} />
      <Loaded state={list}>
        {({ customers }) => {
          const best = customers.reduce<Customer | null>((a, c) => (c.spent > (a?.spent ?? 0) ? c : a), null);
          const shown = customers.filter((c) => matches(find, c.name, c.phone, BUYER_TYPES[c.type]));
          return (
            <>
              <StatTiles cols={3}>
                <StatTile label="Customers" icon={Users} tone="green" value={customers.length} />
                <StatTile label="Can order online" icon={Smartphone} tone="navy" value={customers.filter((c) => c.hasAccount).length} />
                <StatTile label="Buys the most" icon={TrendingUp} tone="gold" value={best?.name ?? "-"} hint={best ? kes(best.spent) : undefined} />
              </StatTiles>
              <div className="dt fa-people">
                <Find value={find} onChange={setFind} placeholder="Find a customer" />
                {shown.length === 0 ? <Blank icon={UserSquare2} title={find ? "Nobody found" : "No customers yet"} /> : (
                  <table>
                    <thead><tr><th>Customer</th><th className="hide-sm">Kind</th><th className="hide-sm">Eggs bought</th><th className="hide-sm">Last bought</th><th className="num">Spent</th><th className="act hide-sm"><span className="sr-only">Open</span></th></tr></thead>
                    <tbody>
                      {shown.map((c) => (
                        <tr key={c.id}>
                          <td><div className="dt-person"><Avatar name={c.name} /><div><button type="button" onClick={() => setOpen({ what: "see", customer: c })}>{c.name}</button>{c.phone ? <span>{c.phone}</span> : <span className="show-sm">{BUYER_TYPES[c.type]}</span>}{c.demo && <Demo />}</div></div></td>
                          <td className="hide-sm">{BUYER_TYPES[c.type]}{c.hasAccount && <> <span className="pill pill-green">Online</span></>}</td>
                          <td className="hide-sm">{c.eggs ? formatEggs(c.eggs) : "-"}</td>
                          <td className="hide-sm">{c.lastAt ? formatDay(c.lastAt) : "-"}</td>
                          <td className="num dt-amount">{kes(c.spent)}</td>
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
      {open?.what === "form" && <CustomerForm customer={open.customer} onClose={close} onSaved={saved} />}
      {open?.what === "pin" && open.customer && <PinForm customer={open.customer} onClose={close} onSaved={saved} />}
      {open?.what === "see" && open.customer && <See customer={open.customer} onClose={close} onOpen={(what) => setOpen({ what, customer: open.customer })} />}
    </div>
  );
}
