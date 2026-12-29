import { useStaff } from "@/context/session";
import { errorMessage } from "@/services/api";
import { toast } from "@/services/toast";

/** Asks first, then signs out. FarmFrame then shows the sign-in page. */
export function useSignOut() {
  const { user, signOut } = useStaff();
  return async () => {
    if (!(await toast.signOut({ name: user?.name, detail: user?.email ?? user?.phone }))) return;
    try {
      await signOut();
      toast.success("Signed out");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
}
