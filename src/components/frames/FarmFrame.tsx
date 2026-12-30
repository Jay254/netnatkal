"use client";
import type { ReactNode } from "react";
import { StaffProvider, useStaff } from "@/context/session";
import AppShell from "@/components/layout/AppShell";
import { findActiveItem, NAVIGATION } from "@/components/layout/navigation";
import { LoadFailed } from "@/components/form/States";
import FarmMark from "@/components/FarmMark";
import { Navigate } from "@/lib/router";
import FirstPassword from "@/views/farm/FirstPassword";
import { usePageFrame } from "./usePageFrame";

const SIGNED_OUT_PAGES = ["/farm/login", "/farm/forgot-password"];

/** The page someone was on their way to, carried through sign-in. Only pages of the staff side. */
const signInFor = (pathname: string) => (pathname === "/farm" ? "/farm/login" : `/farm/login?next=${encodeURIComponent(pathname + window.location.search)}`);
const nextPage = () => {
  const next = new URLSearchParams(window.location.search).get("next") ?? "";
  return next.startsWith("/farm/") && !SIGNED_OUT_PAGES.some((page) => next.startsWith(page)) ? next : "/farm";
};

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePageFrame();
  const { status, user, left, check } = useStaff();
  const signedOutPage = SIGNED_OUT_PAGES.includes(pathname);

  if (signedOutPage) return user ? <Navigate to={nextPage()} replace /> : children;
  if (status === "loading") return <div className="farm-opening" role="status"><FarmMark size={56} /><span>Opening the farm…</span></div>;
  if (status === "unreachable") return <LoadFailed message="No connection to the farm server. Check your internet and try again." onRetry={check} />;
  if (!user) return <Navigate to={left ? "/farm/login" : signInFor(pathname)} replace />;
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
