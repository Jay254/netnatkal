import type { ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { Navigate } from "@/lib/router";

/** Pages for signed-out visitors; anyone signed in goes to the home page. */
export default function GuestRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return status === "authenticated" ? <Navigate to="/" replace /> : children;
}
