import { LogOut, Mail, Phone } from "lucide-react";
import { ROLE_LABELS } from "@/components/layout/navigation";
import { useSignOut } from "@/components/layout/useSignOut";
import { Card, PageHeader } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { initials } from "@/lib/text";
import PasswordForm from "./PasswordForm";

export default function Account() {
  const { user } = useStaff();
  const signOut = useSignOut();
  if (!user) return null;
  return (
    <div className="fa">
      <PageHeader title="My account" subtitle="Your details and your password." />
      <section className="fa-card fa-hero" aria-label="About you">
        <span className="fa-avatar" aria-hidden="true">{initials(user.name)}</span>
        <div>
          <p className="fa-hero-name"><b>{user.name}</b> <span className="pill pill-green">{ROLE_LABELS[user.role]}</span></p>
          <ul>
            {user.phone && <li><Phone size={16} aria-label="Phone" /> {user.phone}</li>}
            {user.email && <li><Mail size={16} aria-label="Email" /> {user.email}</li>}
          </ul>
          {user.role !== "owner" && <p className="fa-note">Something wrong? Ask the owner to change it.</p>}
        </div>
        <button type="button" className="f-btn" onClick={() => void signOut()}><LogOut size={19} aria-hidden="true" /> Sign out</button>
      </section>
      <Card title="Change password" sub="Only you should know it."><div className="fa-form-width"><PasswordForm /></div></Card>
    </div>
  );
}
