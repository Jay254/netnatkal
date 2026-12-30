import { ArrowUpRight, LogOut } from "lucide-react";
import { ROLE_HINTS, ROLE_LABELS } from "@/components/layout/navigation";
import { useSignOut } from "@/components/layout/useSignOut";
import { Card, PageHeader } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import { initials } from "@/lib/text";
import PasswordForm from "./PasswordForm";

/** Who is signed in, as a table, with the password form beside it. */
export default function Account() {
  const { user } = useStaff();
  const signOut = useSignOut();
  if (!user) return null;
  const owner = user.role === "owner";
  const none = <span className="fa-missing">None</span>;
  return (
    <div className="fa">
      <PageHeader title="My account" subtitle="Your details and your password." />
      <div className="ac">
        <section className="fa-card" aria-label="Your details">
          <div className="ac-who">
            <span aria-hidden="true">{initials(user.name)}</span>
            <div><h2>{user.name}</h2><span className="pill pill-green">{ROLE_LABELS[user.role]}</span></div>
          </div>
          <table>
            <tbody>
              <tr><th scope="row">Job</th><td>{ROLE_HINTS[user.role]}</td></tr>
              <tr><th scope="row">Phone</th><td>{user.phone ?? none}{user.phone && <small>You can sign in with it.</small>}</td></tr>
              <tr><th scope="row">Email</th><td>{user.email ?? none}<small>{user.email ? "You can sign in with it, and get a code if you forget your password." : `Without one you can't reset a forgotten password yourself.${owner ? "" : " The owner can give you a new one."}`}</small></td></tr>
            </tbody>
          </table>
          <div className="ac-foot">
            {owner ? <Link to="/farm/staff" className="fa-card-link">Change these under Staff <ArrowUpRight size={15} aria-hidden="true" /></Link> : <p className="fa-note">Something wrong? Ask the owner to change it.</p>}
            <button type="button" className="f-btn" onClick={() => void signOut()}><LogOut size={19} aria-hidden="true" /> Sign out</button>
          </div>
        </section>
        <Card title="Change password" sub="Other phones and computers using your account are signed out."><PasswordForm /></Card>
      </div>
    </div>
  );
}
