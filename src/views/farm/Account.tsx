import { useState } from "react";
import { ArrowUpRight, Briefcase, KeyRound, LogOut, Mail, Phone, ShieldCheck } from "lucide-react";
import Sheet from "@/components/form/Sheet";
import { ROLE_HINTS, ROLE_LABELS } from "@/components/layout/navigation";
import { useSignOut } from "@/components/layout/useSignOut";
import { PageHeader } from "@/components/page/Page";
import { Fact, PROFILE, PROFILE_LINK, ProfileButton, ProfileCard, ProfileTop } from "@/components/profile/Profile";
import { useStaff } from "@/context/session";
import { Link } from "@/lib/router";
import PasswordForm from "./PasswordForm";

/** Who is signed in, what they do and how they sign in. Their details are changed by the owner, under Staff. */
export default function Account() {
  const { user } = useStaff();
  const signOut = useSignOut();
  const [changing, setChanging] = useState(false);
  if (!user) return null;
  const owner = user.role === "owner";
  return (
    <div className="fa">
      <PageHeader title="My account" subtitle="Your details and your password." />
      <div className={PROFILE}>
        <ProfileTop name={user.name} role={ROLE_LABELS[user.role]} line={ROLE_HINTS[user.role]}>
          <ProfileButton icon={KeyRound} onClick={() => setChanging(true)}>Change password</ProfileButton>
          <ProfileButton icon={LogOut} look="quiet" onClick={() => void signOut()}>Sign out</ProfileButton>
        </ProfileTop>
        <div className="grid gap-5 lg:grid-cols-2">
          <ProfileCard title="Contact" foot={owner ? <Link to="/farm/staff" className={PROFILE_LINK}>Change these under Staff <ArrowUpRight size={16} aria-hidden="true" /></Link> : "Something wrong? Ask the owner to change it."}>
            <Fact icon={Phone} label="Phone number">{user.phone ?? "None"}</Fact>
            <Fact icon={Mail} label="Email address">{user.email ?? "None"}</Fact>
          </ProfileCard>
          <ProfileCard title="Work and sign-in">
            <Fact icon={Briefcase} label="Your job">{ROLE_LABELS[user.role]}</Fact>
            <Fact icon={KeyRound} label="You sign in with">{[user.phone && "Phone number", user.email && "Email address"].filter(Boolean).join(" or ").replace("or Email", "or email")}</Fact>
            <Fact icon={ShieldCheck} label="If you forget your password">{user.email ? "Get a code by email" : owner ? "Add an email address first" : "Ask the owner for a new one"}</Fact>
          </ProfileCard>
        </div>
        {changing && (
          <Sheet icon={KeyRound} title="Change password" about="Other phones and computers using your account are signed out" onClose={() => setChanging(false)}>
            <PasswordForm onDone={() => setChanging(false)} />
          </Sheet>
        )}
      </div>
    </div>
  );
}
