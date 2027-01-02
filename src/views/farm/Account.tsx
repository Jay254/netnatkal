import { useState } from "react";
import { Camera, KeyRound, LogOut, Monitor, MonitorSmartphone, Smartphone } from "lucide-react";
import Sheet from "@/components/form/Sheet";
import { ROLE_HINTS, ROLE_LABELS } from "@/components/layout/navigation";
import { useSignOut } from "@/components/layout/useSignOut";
import { Avatar } from "@/components/page/DataTable";
import { Card, PageHeader } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { photoUrl } from "@/lib/photo";
import { useLoad } from "@/lib/useLoad";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import PasswordForm from "./PasswordForm";
import PhotoSheet from "./PhotoSheet";

const ROLE_PILL = { owner: "pill-gold", manager: "pill-green", worker: "pill-gray" } as const;
const month = (at: string) => new Date(at).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", month: "short", year: "numeric" });

type Device = { id: string; name: string; signedInAt: string; lastUsedAt: string; current: boolean };
const DAY = 86_400_000;
/** "today", "yesterday", "3 days ago", then the date. */
function ago(at: string) {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
  const days = Math.round((+new Date(day(new Date())) - +new Date(day(new Date(at)))) / DAY);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(at).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short" });
}
const isPhone = (name: string) => /iPhone|iPad|Android/.test(name);

/** Who is signed in, what they do and how they sign in. Their details are changed by the owner, under Staff; the photo is their own. */
export default function Account() {
  const { user, signedIn } = useStaff();
  const signOut = useSignOut();
  const account = useLoad<{ since: string; devices: Device[] }>(farmApi, "/auth/account");
  const [open, setOpen] = useState<"password" | "photo" | null>(null);
  const [ending, setEnding] = useState<string | null>(null);
  if (!user) return null;
  const owner = user.role === "owner";
  const devices = account.data?.devices ?? [];
  const others = devices.filter((d) => !d.current).length;
  /** One device by its id, or every other one. */
  const end = async (device: Device | "others") => {
    setEnding(device === "others" ? "others" : device.id);
    try {
      if (device === "others") {
        const { data } = await farmApi.post<{ ended: number }>("/auth/sign-out-others");
        toast.success("Other devices signed out", `Ended: ${data.ended}`);
      } else {
        await farmApi.delete(`/auth/sessions/${device.id}`);
        toast.success("Device signed out", device.name);
      }
      void account.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setEnding(null);
    }
  };
  return (
    <div className="fa">
      <PageHeader title="My account" subtitle="Details · Photo · Password" />
      <section className="fa-card ac-me" aria-label="Who you are">
        <button type="button" className="ac-photo" onClick={() => setOpen("photo")} aria-label={user.photo ? "Change photo" : "Add a photo"}>
          <Avatar name={user.name} size="xl" photo={photoUrl(user.id, user.photo)} />
          <span className="ac-photo-badge" aria-hidden="true"><Camera size={15} /></span>
        </button>
        <div className="ac-who">
          <h2>{user.name} <span className={`pill ${ROLE_PILL[user.role]}`}>{ROLE_LABELS[user.role]}</span></h2>
          <p className="fa-card-sub">{ROLE_HINTS[user.role]}</p>
          <button type="button" className="f-link ac-photo-link" onClick={() => setOpen("photo")}>{user.photo ? "Change photo" : "Add a photo"}</button>
        </div>
        <div className="f-actions">
          <button type="button" className="f-btn f-btn-main" onClick={() => setOpen("password")}><KeyRound size={18} aria-hidden="true" /> Change password</button>
          <button type="button" className="f-btn" onClick={() => void signOut()}><LogOut size={18} aria-hidden="true" /> Sign out</button>
        </div>
      </section>
      <div className="fa-lead-grid ac-grid">
        <Card title="Contact" link={owner ? { to: "/farm/staff", label: "Edit in Staff" } : undefined}>
          <dl className="fe-sum">
            <div><dt>Phone</dt><dd>{user.phone ?? "none"}</dd></div>
            <div><dt>Email</dt><dd>{user.email ?? "none"}</dd></div>
            <div><dt>Member since</dt><dd>{account.data ? month(account.data.since) : "-"}</dd></div>
          </dl>
          {!owner && <p className="fa-note">Changes: ask the owner</p>}
        </Card>
        <Card title="Role and sign-in">
          <dl className="fe-sum">
            <div><dt>Role</dt><dd>{ROLE_LABELS[user.role]}</dd></div>
            <div><dt>Sign in with</dt><dd>{[user.phone && "Phone", user.email && "Email"].filter(Boolean).join(" or ").replace("or Email", "or email")}</dd></div>
            <div><dt>Forgot password</dt><dd>{user.email ? "Email code" : owner ? "Add an email first" : "Ask the owner"}</dd></div>
          </dl>
        </Card>
      </div>
      <Card title="Devices" sub={account.data ? `Signed in: ${devices.length}` : undefined} side={others > 1 ? <button type="button" className="f-btn" disabled={ending !== null} onClick={() => void end("others")}><MonitorSmartphone size={18} aria-hidden="true" /> Sign out all others</button> : undefined}>
        {account.data && (
          <ul className="fa-rows ac-devices">
            {devices.map((d) => {
              const Icon = isPhone(d.name) ? Smartphone : Monitor;
              return (
                <li key={d.id}>
                  <span className="dt-person"><span className="fa-icon"><Icon size={19} aria-hidden="true" /></span><span>{d.name}<small>Last used: {ago(d.lastUsedAt)} · Signed in: {ago(d.signedInAt)}</small></span></span>
                  {d.current ? <span className="pill pill-green">This device</span> : <button type="button" className="f-link" disabled={ending !== null} onClick={() => void end(d)}>Sign out</button>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {open === "password" && (
        <Sheet icon={KeyRound} title="Change password" about="Signs out your other devices" onClose={() => setOpen(null)}>
          <PasswordForm onDone={() => { setOpen(null); void account.reload(); }} />
        </Sheet>
      )}
      {open === "photo" && (
        <PhotoSheet name={user.name} photo={photoUrl(user.id, user.photo)} url="/auth/photo" onClose={() => setOpen(null)} onSaved={(photo) => { signedIn({ ...user, photo }); setOpen(null); }} />
      )}
    </div>
  );
}
