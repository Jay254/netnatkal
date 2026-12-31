import { useId, useState, type FormEvent } from "react";
import { ArrowRight, CircleDot, KeyRound, LogOut, Package, Pencil, Phone, User, Wallet } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { changePinSchema, customerDetailsSchema } from "@shared/schemas";
import { formatDay } from "@shared/time";
import { FormError, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import { Fact, PROFILE, PROFILE_LINK, ProfileButton, ProfileCard, ProfileTop } from "@/components/profile/Profile";
import { useCustomer, type CustomerUser } from "@/context/session";
import { Link } from "@/lib/router";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, shopApi } from "@/services/api";
import { toast } from "@/services/toast";
import { SAYS, type ShopOrder } from "./orders-types";
import PinField from "./PinField";
import SignedIn from "./SignedIn";

function NameForm({ user, onDone }: { user: CustomerUser; onDone: () => void }) {
  const { signedIn } = useCustomer();
  const [name, setName] = useState(user.name);
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(customerDetailsSchema, { name }, async (v) => signedIn((await shopApi.put<{ user: CustomerUser }>("/me", v)).data.user))) {
      toast.success("Saved");
      onDone();
    }
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <TextField required label="Your name" autoComplete="name" value={name} onChange={setName} error={errorFor("name")} />
      <FormError>{otherError("name")}</FormError>
      <Submit busy={busy}>Save name</Submit>
    </form>
  );
}

function PinForm({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(changePinSchema, { current, next }, (v) => shopApi.post("/me/pin", v))) {
      toast.success("PIN changed");
      onDone();
    }
  };
  return (
    <form className="f-form" onSubmit={save} noValidate>
      <PinField label="PIN you use now" value={current} onChange={setCurrent} error={errorFor("current")} />
      <PinField label="New PIN" hint="6 numbers. Not your M-Pesa PIN." isNew value={next} onChange={setNext} error={errorFor("next")} />
      <FormError>{otherError("current", "next")}</FormError>
      <Submit busy={busy}>Change PIN</Submit>
    </form>
  );
}

const TABS = ["Name", "PIN"] as const;
function EditSheet({ user, onClose }: { user: CustomerUser; onClose: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Name");
  const id = useId();
  return (
    <Sheet icon={Pencil} title="Edit your details" onClose={onClose}>
      <div role="tablist" aria-label="What to change" className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
        {TABS.map((name) => (
          <button
            key={name} type="button" role="tab" id={`${id}-${name}`} aria-selected={tab === name} aria-controls={`${id}-panel`} tabIndex={tab === name ? 0 : -1} onClick={() => setTab(name)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              const other = TABS[1 - TABS.indexOf(name)];
              setTab(other);
              document.getElementById(`${id}-${other}`)?.focus();
            }}
            className={`min-h-12 rounded-lg font-bold transition focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-navy ${tab === name ? "bg-white text-navy shadow-sm" : "text-gray-600 hover:text-navy"}`}
          >{name}</button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>{tab === "Name" ? <NameForm user={user} onDone={onClose} /> : <PinForm onDone={onClose} />}</div>
    </Sheet>
  );
}

function LatestOrder() {
  const list = useLoad<{ orders: ShopOrder[] }>(shopApi, "/orders");
  const some = !!list.data?.orders.length;
  return (
    <ProfileCard title="Latest order" foot={list.data && <Link to={some ? "/orders" : "/#order"} className={PROFILE_LINK}>{some ? "See all your orders" : "Order eggs"} <ArrowRight size={16} aria-hidden="true" /></Link>}>
      <Loaded state={list}>
        {({ orders: [last] }) => last
          ? <>
            <Fact icon={Package} label={formatDay(last.orderedAt)}>{formatEggs(last.eggs)}</Fact>
            <Fact icon={Wallet} label="Total">KES {last.total.toLocaleString("en-KE")}</Fact>
            <Fact icon={CircleDot} label="Where it is now">{SAYS[last.status].title}</Fact>
          </>
          : <Fact icon={Package} label="Orders">You haven&apos;t ordered yet</Fact>}
      </Loaded>
    </ProfileCard>
  );
}

function Details({ user }: { user: CustomerUser }) {
  const { signOut } = useCustomer();
  const [editing, setEditing] = useState(false);
  return (
    <div className={PROFILE}>
      <ProfileTop as="h1" name={user.name} role="Customer" line="Your details and your latest order.">
        <ProfileButton icon={Pencil} onClick={() => setEditing(true)}>Edit details</ProfileButton>
        <ProfileButton icon={LogOut} look="quiet" onClick={() => signOut().catch((err) => toast.error(errorMessage(err)))}>Sign out</ProfileButton>
      </ProfileTop>
      <div className="grid gap-5 lg:grid-cols-2">
        <ProfileCard title="Your details">
          <Fact icon={User} label="Name">{user.name}</Fact>
          <Fact icon={Phone} label="Phone number" note="You sign in with it. Call the farm to change it.">{user.phone}</Fact>
          <Fact icon={KeyRound} label="PIN" note="Never the same as your M-Pesa PIN.">6 numbers, only you know them</Fact>
        </ProfileCard>
        <LatestOrder />
      </div>
      {editing && <EditSheet user={user} onClose={() => setEditing(false)} />}
    </div>
  );
}

export default function MyDetails() {
  return <SignedIn>{(user) => <Details user={user} />}</SignedIn>;
}
