import type { ReactNode } from "react";
import { LoadFailed } from "@/components/form/States";
import PageLoader from "@/components/shared/PageLoader";
import { useCustomer, type CustomerUser } from "@/context/session";
import { Navigate } from "@/lib/router";

/** Pages of an account: a visitor is sent to sign in. */
export default function SignedIn({ children }: { children: (user: CustomerUser) => ReactNode }) {
  const { status, user, check } = useCustomer();
  if (status === "loading") return <PageLoader />;
  if (status === "unreachable") return <LoadFailed message="No connection to the farm. Check your internet and try again." onRetry={check} />;
  return user ? children(user) : <Navigate to="/signin" replace />;
}
