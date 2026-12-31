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
    // An address such as /#order opens at that part of the page.
    const part = window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (part) part.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname]);
  return pathname;
}
