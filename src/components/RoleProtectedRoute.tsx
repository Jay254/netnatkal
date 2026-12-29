import type { ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { Navigate } from "@/lib/router";
import type { UserRole } from "@/services/authStorage";

/** Shows the page only to these roles; others go to the home page. (AppFrame has already checked the session.) */
export default function RoleProtectedRoute({ children, roles }: { children: ReactNode; roles: UserRole[] }) {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? children : <Navigate to="/" replace />;
}
