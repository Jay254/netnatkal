import { useState, type FormEvent } from "react";
import { Camera, ChevronRight, KeyRound, ShieldCheck, UserPlus, UserX } from "lucide-react";
import { editStaffSchema, MIN_PASSWORD, newStaffSchema, setPasswordSchema, type Role } from "@shared/schemas";
import { Choices, FormError, Submit, TextField } from "@/components/form/Fields";
import Section from "@/components/form/Section";
import Sheet from "@/components/form/Sheet";
import { Loaded } from "@/components/form/States";
import { ROLE_HINTS, ROLE_LABELS } from "@/components/layout/navigation";
import { Avatar } from "@/components/page/DataTable";
import { PageHeader, StatTile, StatTiles } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { photoUrl } from "@/lib/photo";
import { useLoad } from "@/lib/useLoad";
import { useSubmit } from "@/lib/useSubmit";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import PhotoSheet from "./PhotoSheet";

type Member = { id: string; name: string; email: string | null; phone: string | null; role: Role; active: boolean; demo: boolean; mustChangePassword: boolean; photo: string | null };
const ROLE_OPTIONS = (["worker", "manager", "owner"] as const).map((value) => ({ value, label: ROLE_LABELS[value], hint: ROLE_HINTS[value] }));
const JOB_PILL: Record<Role, string> = { owner: "pill-gold", manager: "pill-green", worker: "pill-gray" };
const PASSWORD_HINT = `Min ${MIN_PASSWORD} characters · Tell them in person · They change it at sign-in`;

function StaffForm({ member, self, onClose, onSaved, onPassword, onPhoto }: { member?: Member; self: boolean; onClose: () => void; onSaved: () => void; onPassword: () => void; onPhoto: () => void }) {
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
      toast.success(member ? "Saved" : `Added: ${name.trim()}`, member ? undefined : "Can sign in");
      onSaved();
    }
  };
  return (
    <Sheet icon={UserPlus} title={member ? `Edit staff · ${member.name}` : "Add staff"} about={member ? ROLE_LABELS[member.role] : "Can sign in once saved"} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        {member && <div className="st-photo"><Avatar name={member.name} size="lg" photo={photoUrl(member.id, member.photo)} /><button type="button" className="f-btn" onClick={onPhoto}><Camera size={18} aria-hidden="true" /> {member.photo ? "Change photo" : "Add a photo"}</button></div>}
        <Section icon={UserPlus} title="Details" done={Boolean(name.trim() && (self || role))}>
          <TextField required label="Name" placeholder="e.g. Jane Wanjiku" value={name} onChange={setName} autoComplete="off" error={errorFor("name")} />
          {!self && <Choices required label="Role" value={role} options={ROLE_OPTIONS} onChange={setRole} error={errorFor("role")} />}
        </Section>
        <Section icon={KeyRound} title="Sign-in" done={Boolean((phone || email) && (member || password))}>
          <TextField half label="Phone" type="tel" value={phone} onChange={setPhone} autoComplete="off" placeholder="0712 345 678" hint="Phone or email required" error={errorFor("phone")} />
          <TextField half label="Email" placeholder="e.g. jane@email.com" type="email" value={email} onChange={setEmail} autoComplete="off" hint="Needed to reset own password" error={errorFor("email")} />
          {!member && <TextField required label="Temporary password" value={password} onChange={setPassword} autoComplete="off" autoCapitalize="none" spellCheck={false} hint={PASSWORD_HINT} error={errorFor("password")} />}
        </Section>
        <FormError>{otherError("name", "role", "phone", "email", "password")}</FormError>
        <Submit busy={busy} about={name}>{member ? "Save" : "Add staff"}</Submit>
      </form>
      {member && !self && (
        <div className="f-form fa-extra">
          {member.active && <button type="button" className="f-btn" onClick={onPassword}>Reset password</button>}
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
      toast.success("Password reset", member.name);
      onSaved();
    }
  };
  return (
    <Sheet icon={KeyRound} title={`Reset password · ${member.name}`} onClose={onClose}>
      <form className="f-form" onSubmit={save} noValidate>
        <TextField required label="New password" value={password} onChange={setPassword} autoComplete="off" autoCapitalize="none" spellCheck={false} hint={PASSWORD_HINT} error={errorFor("password")} />
        <FormError>{otherError("password")}</FormError>
        <Submit busy={busy}>Save password</Submit>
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
      toast.success(active ? `Enabled: ${name}` : `Disabled: ${name}`);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };
  if (!member.active) return <button type="button" className="f-btn" disabled={busy} onClick={() => void set(true)}>Enable account</button>;
  if (!sure) return <button type="button" className="f-btn" onClick={() => setSure(true)}>Disable account</button>;
  return (
    <div className="f-form f-inset">
      <p className="fa-note">Signs out now · Can&apos;t sign in · Records kept · Can be enabled again</p>
      <div className="f-actions">
        <button type="button" className="f-btn" onClick={() => setSure(false)}>Cancel</button>
        <button type="button" className="f-btn f-btn-danger" disabled={busy} onClick={() => void set(false)}>Disable</button>
      </div>
    </div>
  );
}

/** Staff accounts: only the owner gets here. */
export default function Staff() {
  const { user, signedIn } = useStaff();
  const staff = useLoad<{ staff: Member[] }>(farmApi, "/staff");
  const [open, setOpen] = useState<{ sheet: "form" | "password" | "photo"; member?: Member } | null>(null);
  const saved = () => {
    setOpen(null);
    void staff.reload();
  };

  return (
    <div className="fa">
      <PageHeader
        title="Staff" subtitle="Sign-in accounts · Roles"
        actions={<button type="button" className="f-btn f-btn-main" onClick={() => setOpen({ sheet: "form" })}><UserPlus size={19} aria-hidden="true" /> Add staff</button>}
      />
      <Loaded state={staff}>
        {(data) => (
          <>
            <StatTiles cols={3}>
              <StatTile label="Active" icon={ShieldCheck} tone="green" value={data.staff.filter((m) => m.active).length} />
              <StatTile label="Temporary password" icon={KeyRound} tone="gold" value={data.staff.filter((m) => m.active && m.mustChangePassword).length} />
              <StatTile label="Disabled" icon={UserX} tone="gray" value={data.staff.filter((m) => !m.active).length} />
            </StatTiles>
            <div className="dt fa-people">
              <table>
                <thead><tr><th>Person</th><th className="hide-sm">Role</th><th className="hide-sm">Email</th><th>Status</th><th className="act hide-sm"><span className="sr-only">Open</span></th></tr></thead>
                <tbody>
                  {data.staff.map((m) => (
                    <tr key={m.id} className={m.active ? "" : "off"}>
                      <td>
                        <div className="dt-person">
                          <Avatar name={m.name} photo={photoUrl(m.id, m.photo)} />
                          <div>
                            <button type="button" onClick={() => setOpen({ sheet: "form", member: m })}>{m.name}{m.id === user?.id && " (you)"}</button>
                            <span>{m.phone ?? m.email}</span>
                            <span className="show-sm">{ROLE_LABELS[m.role]}</span>
                          </div>
                        </div>
                      </td>
                      <td className="hide-sm"><span className={`pill ${JOB_PILL[m.role]}`}>{ROLE_LABELS[m.role]}</span></td>
                      <td className="hide-sm">{m.email ?? <span className="dt-muted">-</span>}</td>
                      <td>
                        <div className="dt-chips">
                          {!m.active ? <span className="pill pill-gray">Disabled</span> : m.mustChangePassword ? <span className="pill pill-amber">Temporary password</span> : <span className="pill pill-green"><i className="dot" /> Active</span>}
                        </div>
                      </td>
                      <td className="act hide-sm"><ChevronRight size={18} aria-hidden="true" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Loaded>
      {open?.sheet === "form" && (
        <StaffForm member={open.member} self={open.member?.id === user?.id} onClose={() => setOpen(null)} onSaved={saved} onPassword={() => setOpen({ sheet: "password", member: open.member })} onPhoto={() => setOpen({ sheet: "photo", member: open.member })} />
      )}
      {open?.sheet === "password" && open.member && <PasswordForm member={open.member} onClose={() => setOpen(null)} onSaved={saved} />}
      {open?.sheet === "photo" && open.member && (
        <PhotoSheet
          name={open.member.name} photo={photoUrl(open.member.id, open.member.photo)}
          url={open.member.id === user?.id ? "/auth/photo" : `/staff/${open.member.id}/photo`}
          onClose={() => setOpen(null)}
          onSaved={(photo) => { if (user && open.member?.id === user.id) signedIn({ ...user, photo }); saved(); }}
        />
      )}
    </div>
  );
}
