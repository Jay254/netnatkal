import { useState } from "react";
import { ArrowUpRight, Briefcase, KeyRound, LogOut, Mail, Phone, ShieldCheck } from "lucide-react";
import Sheet from "@/components/form/Sheet";
import { ROLE_HINTS, ROLE_LABELS } from "@/components/layout/navigation";
import { useSignOut } from "@/components/layout/useSignOut";
import { PageHeader } from "@/components/page/Page";
import { Fact, PROFILE_FARM, PROFILE_LINK_FARM, ProfileButton, ProfileCard, ProfileTone, ProfileTop } from "@/components/profile/Profile";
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
      <PageHeader title="My account" subtitle="Details · Password" />
      <ProfileTone value="green">
      <div className={PROFILE_FARM}>
        <ProfileTop name={user.name} role={ROLE_LABELS[user.role]} line={ROLE_HINTS[user.role]}>
          <ProfileButton icon={KeyRound} onClick={() => setChanging(true)}>Change password</ProfileButton>
          <ProfileButton icon={LogOut} look="quiet" onClick={() => void signOut()}>Sign out</ProfileButton>
        </ProfileTop>
        <div className="grid gap-5 lg:grid-cols-2">
          <ProfileCard title="Contact" foot={owner ? <Link to="/farm/staff" className={PROFILE_LINK_FARM}>Edit in Staff <ArrowUpRight size={16} aria-hidden="true" /></Link> : "Changes: ask the owner"}>
            <Fact icon={Phone} label="Phone">{user.phone ?? "none"}</Fact>
            <Fact icon={Mail} label="Email">{user.email ?? "none"}</Fact>
          </ProfileCard>
          <ProfileCard title="Role and sign-in">
            <Fact icon={Briefcase} label="Role">{ROLE_LABELS[user.role]}</Fact>
            <Fact icon={KeyRound} label="Sign in with">{[user.phone && "Phone", user.email && "Email"].filter(Boolean).join(" or ").replace("or Email", "or email")}</Fact>
            <Fact icon={ShieldCheck} label="Forgot password">{user.email ? "Email code" : owner ? "Add an email first" : "Ask the owner"}</Fact>
          </ProfileCard>
        </div>
        {changing && (
          <Sheet icon={KeyRound} title="Change password" about="Signs out your other devices" onClose={() => setChanging(false)}>
            <PasswordForm onDone={() => setChanging(false)} />
          </Sheet>
        )}
      </div>
      </ProfileTone>
    </div>
  );
}
