import { useState, type FormEvent } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { editStaffSchema, MIN_PASSWORD, newStaffSchema, setPasswordSchema, type Role } from "@shared/schemas";
import { Choices, FormError, Submit, TextField } from "@/components/form/Fields";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import { ROLE_LABELS } from "@/components/layout/navigation";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { Demo } from "./Badges";

type Member = { id: string; name: string; email: string | null; phone: string | null; role: Role; active: boolean; demo: boolean; mustChangePassword: boolean };
const ROLE_OPTIONS: { value: Role; label: string; hint: string }[] = [
  { value: "worker", label: "Farm worker", hint: "Records farm work. Never sees money." },
  { value: "manager", label: "Manager", hint: "Runs the farm day to day and sells eggs." },
  { value: "owner", label: "Owner", hint: "Sees and changes everything." },
];
const PASSWORD_HINT = `At least ${MIN_PASSWORD} characters. Tell them in person; they choose their own when they sign in.`;

function StaffForm({ member, self, onClose, onSaved, onPassword }: { member?: Member; self: boolean; onClose: () => void; onSaved: () => void; onPassword: () => void }) {
  const [name, setName] = useState(member?.name ?? "");
  const [role, setRole] = useState<Role | null>(member?.role ?? null);
  const [phone, setPhone] = useState(member?.phone ?? "");
  const [email, setEmail] = useState(member?.email ?? "");
  const [password, setPassword] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const details = { name, role: role as Role, phone, email };
    const ok = member
      ? await submit(editStaffSchema, { ...details, active: member.active }, (v) => farmApi.put(`/staff/${member.id}`, v))
      : await submit(newStaffSchema, { ...details, password }, (v) => farmApi.post("/staff", v));
    if (ok) {
      toast.success(member ? "Saved" : `${name.trim()} can sign in now`);
      onSaved();
    }
  };
  return (
    <Sheet title={member ? member.name : "Add staff"} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField label="Name" value={name} onChange={setName} autoComplete="off" error={errorFor("name")} />
        {!self && <Choices label="What do they do?" value={role} options={ROLE_OPTIONS} onChange={setRole} error={errorFor("role")} />}
        <TextField label="Phone" type="tel" value={phone} onChange={setPhone} autoComplete="off" placeholder="0712 345 678" error={errorFor("phone")} />
        <TextField label="Email (optional)" type="email" value={email} onChange={setEmail} autoComplete="off" hint="Lets them reset their own password." error={errorFor("email")} />
        {!member && <TextField label="First password" value={password} onChange={setPassword} autoComplete="off" autoCapitalize="none" spellCheck={false} hint={PASSWORD_HINT} error={errorFor("password")} />}
        <FormError>{otherError("name", "role", "phone", "email", "password")}</FormError>
        <Submit busy={busy}>{member ? "Save" : "Add staff"}</Submit>
      </form>
      {member && !self && (
        <div className="f-form fa-extra">
          {member.active && <button type="button" className="f-btn" onClick={onPassword}>Give a new password</button>}
          <TurnOff member={member} onSaved={onSaved} />
        </div>
      )}
    </Sheet>
  );
}

function PasswordForm({ member, onClose, onSaved }: { member: Member; onClose: () => void; onSaved: () => void }) {
  const [password, setPassword] = useState("");
  const { busy, submit, errorFor, otherError } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await submit(setPasswordSchema, { password }, (v) => farmApi.post(`/staff/${member.id}/password`, v))) {
      toast.success("New password set");
      onSaved();
    }
  };
  return (
    <Sheet title={`New password for ${member.name}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField label="New password" value={password} onChange={setPassword} autoComplete="off" autoCapitalize="none" spellCheck={false} hint={PASSWORD_HINT} error={errorFor("password")} />
        <FormError>{otherError("password")}</FormError>
        <Submit busy={busy}>Set password</Submit>
      </form>
    </Sheet>
  );
}

function TurnOff({ member, onSaved }: { member: Member; onSaved: () => void }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = async (active: boolean) => {
    const { name, role, phone, email } = member;
    setBusy(true);
    try {
      await farmApi.put(`/staff/${member.id}`, { name, role, phone, email, active });
      toast.success(active ? `${name} can sign in again` : `${name} is signed out`);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };
  if (!member.active) return <button type="button" className="f-btn" disabled={busy} onClick={() => void set(true)}>Turn account back on</button>;
  if (!sure) return <button type="button" className="f-btn" onClick={() => setSure(true)}>Turn account off</button>;
  return (
    <div className="f-form f-inset">
      <p className="fa-note">{member.name} is signed out right away and can&apos;t sign in. What they recorded stays, and you can turn the account back on.</p>
      <div className="f-actions">
        <button type="button" className="f-btn" onClick={() => setSure(false)}>Keep it on</button>
        <button type="button" className="f-btn f-btn-danger" disabled={busy} onClick={() => void set(false)}>Turn off</button>
      </div>
    </div>
  );
}

/** Staff accounts: only the owner gets here. */
export default function Staff() {
  const { user } = useStaff();
  const staff = useLoad<{ staff: Member[] }>(farmApi, "/staff");
  const [open, setOpen] = useState<{ sheet: "form" | "password"; member?: Member } | null>(null);
  const saved = () => {
    setOpen(null);
    void staff.reload();
  };

  return (
    <div className="fa fa-narrow">
      <div className="fa-top">
        <p className="fa-total">People who can sign in to the farm</p>
        <button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ sheet: "form" })}><Plus size={20} aria-hidden="true" /> Add staff</button>
      </div>
      <Loaded state={staff}>
        {(data) => (
          <ul className="fa-people">
            {data.staff.map((m) => (
              <li key={m.id} className={m.active ? "" : "off"}>
                <button type="button" onClick={() => setOpen({ sheet: "form", member: m })}>
                  <span className={`fa-face ${m.role}`} aria-hidden="true">{m.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
                  <span className="fa-who">
                    <b>{m.name}{m.id === user?.id && " (you)"}</b>
                    <span>{ROLE_LABELS[m.role]}, {m.phone ?? m.email}</span>
                    {m.active && m.mustChangePassword && <span>Chooses a new password at the next sign-in</span>}
                  </span>
                  {m.demo && <Demo />}
                  {!m.active && <span className="f-tag f-tag-plain">Turned off</span>}
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      {open?.sheet === "form" && (
        <StaffForm member={open.member} self={open.member?.id === user?.id} onClose={() => setOpen(null)} onSaved={saved} onPassword={() => setOpen({ sheet: "password", member: open.member })} />
      )}
      {open?.sheet === "password" && open.member && <PasswordForm member={open.member} onClose={() => setOpen(null)} onSaved={saved} />}
    </div>
  );
}
