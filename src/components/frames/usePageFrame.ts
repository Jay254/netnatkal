import { useEffect, useLayoutEffect } from "react";
import { useCommitLocationState, useLocation } from "@/lib/router";

// A page refresh should also start at the top, not where the browser last was.
if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}

// useLayoutEffect does nothing on the server.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Every page opens at the top: after a link, a redirect, or back/forward. */
export function usePageFrame() {
  const { pathname } = useLocation();
  useCommitLocationState();
  useIsomorphicLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return pathname;
}
