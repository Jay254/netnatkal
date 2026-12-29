import { LogOut } from "lucide-react";
import { ROLE_LABELS } from "@/components/layout/navigation";
import { useSignOut } from "@/components/layout/useSignOut";
import { useStaff } from "@/context/session";
import PasswordForm from "./PasswordForm";

export default function Account() {
  const { user } = useStaff();
  const signOut = useSignOut();
  if (!user) return null;
  return (
    <div className="fa">
      <div className="fa-grid">
        <section className="fa-card" aria-label="About you">
          <header className="fa-card-head"><h2>{user.name}</h2></header>
          <ul className="fa-rows fa-about">
            <li><span>Job</span><b>{ROLE_LABELS[user.role]}</b></li>
            {user.phone && <li><span>Phone</span><b>{user.phone}</b></li>}
            {user.email && <li><span>Email</span><b>{user.email}</b></li>}
          </ul>
          {user.role !== "owner" && <p className="fa-note">Something wrong? Ask the owner to change it.</p>}
          <div className="f-actions"><button type="button" className="f-btn" onClick={() => void signOut()}><LogOut size={20} aria-hidden="true" /> Sign out</button></div>
        </section>
        <section className="fa-card" aria-label="Change password">
          <header className="fa-card-head"><h2>Change password</h2></header>
          <PasswordForm />
        </section>
      </div>
    </div>
  );
}
