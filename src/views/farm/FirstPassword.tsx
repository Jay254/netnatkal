import { useStaff } from "@/context/session";
import AuthLayout from "@/views/auth/AuthLayout";
import PasswordForm from "./PasswordForm";

/** After the owner gave someone a password: nothing else opens until they choose their own. */
export default function FirstPassword() {
  const { signOut } = useStaff();
  return (
    <AuthLayout>
      <h1>Choose your own password</h1>
      <p className="lg-lead">Only you should know it.</p>
      <PasswordForm currentLabel="Password you were given" />
      <p className="lg-help"><button type="button" className="f-link" onClick={() => void signOut().catch(() => undefined)}>Sign out</button></p>
    </AuthLayout>
  );
}
