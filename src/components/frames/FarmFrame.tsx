"use client";
import type { ReactNode } from "react";
import { StaffProvider, useStaff } from "@/context/session";
import AppShell from "@/components/layout/AppShell";
import { NAVIGATION } from "@/components/layout/navigation";
import { LoadFailed } from "@/components/form/States";
import Loader from "@/components/ui/loader";
import { Navigate } from "@/lib/router";
import FirstPassword from "@/views/farm/FirstPassword";
import { usePageFrame } from "./usePageFrame";

const SIGNED_OUT_PAGES = ["/farm/login", "/farm/forgot-password"];

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePageFrame();
  const { status, user, check } = useStaff();
  const signedOutPage = SIGNED_OUT_PAGES.includes(pathname);

  if (signedOutPage) return user ? <Navigate to="/farm" replace /> : children;
  if (status === "loading") return <Loader size="sm" title="Opening the farm…" subtitle="" className="min-h-screen py-24" />;
  if (status === "unreachable") return <LoadFailed message="No connection to the farm server. Check your internet and try again." onRetry={check} />;
  if (!user) return <Navigate to="/farm/login" replace />;
  if (user.mustChangePassword) return <FirstPassword />;
  // The server refuses too; this only avoids showing a page that couldn't load anything.
  const page = NAVIGATION.find((item) => item.path !== "/farm" && pathname.startsWith(item.path));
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
