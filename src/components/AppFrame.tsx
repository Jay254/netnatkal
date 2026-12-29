"use client";
import { useEffect, useLayoutEffect, type ReactNode } from "react";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import Loader from "@/components/ui/loader";
import AppShell from "@/components/layout/AppShell";
import { Navigate, useCommitLocationState, useLocation } from "@/lib/router";

const PUBLIC_PAGES = ["/login", "/forgot-password"];

// A page refresh should also start at the top, not where the browser last was.
if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}

// useLayoutEffect does nothing on the server.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Session check and signed-in layout around every page. */
function Frame({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  useCommitLocationState();
  // Every page opens at the top: after a link, a redirect, or back/forward.
  useIsomorphicLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const { status, user } = useAuth();

  if (PUBLIC_PAGES.includes(pathname)) return children;
  if (status === "loading") return <Loader size="sm" title="Opening Natnate Limited…" subtitle="" className="min-h-screen py-24" />;
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell>{children}</AppShell>;
}

export default function AppFrame({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <Frame>{children}</Frame>
    </AuthProvider>
  );
}
