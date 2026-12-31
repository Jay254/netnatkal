"use client";
import type { ReactNode } from "react";
import { signInPage } from "@shared/signIn";
import { StaffProvider, useStaff } from "@/context/session";
import AppShell from "@/components/layout/AppShell";
import { findActiveItem, NAVIGATION } from "@/components/layout/navigation";
import { LoadFailed } from "@/components/form/States";
import FarmMark from "@/components/FarmMark";
import { Navigate } from "@/lib/router";
import FirstPassword from "@/views/farm/FirstPassword";
import { usePageFrame } from "./usePageFrame";

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePageFrame();
  const { status, user, left, check } = useStaff();

  if (pathname === "/farm/forgot-password") return user ? <Navigate to="/farm" replace /> : children;
  if (status === "loading") return <div className="farm-opening" role="status"><FarmMark size={56} /><span>Opening the farm…</span></div>;
  if (status === "unreachable") return <LoadFailed message="No connection to the farm server. Check your internet and try again." onRetry={check} />;
  // Whoever is next after a sign-out starts at their own dashboard.
  if (!user) return <Navigate to={signInPage(left ? "/farm" : pathname + window.location.search)} replace />;
  if (user.mustChangePassword) return <FirstPassword />;
  // The server refuses too; this only avoids showing a page that couldn't load anything.
  const page = findActiveItem(NAVIGATION, pathname);
  if (page && !page.roles.includes(user.role)) return <Navigate to="/farm" replace />;
  return <AppShell>{children}</AppShell>;
}

/** Everything under /farm: the staff side. */
export default function FarmFrame({ children }: { children: ReactNode }) {
  return (
    <StaffProvider>
      <Frame>{children}</Frame>
    </StaffProvider>
  );
}
