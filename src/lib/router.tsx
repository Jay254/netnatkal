"use client";
/*
 * The react-router calls the views use (Link, Navigate, useNavigate, useLocation, useSearchParams),
 * on top of the Next.js router. Next has no equivalent of `state` (data handed to the next page, kept with
 * the history entry), so it is stored in window.history.state under `usr`, as react-router does.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ComponentProps } from "react";
import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams as useNextSearchParams } from "next/navigation";

type NavigateOptions = { replace?: boolean; state?: unknown };

/** State for a navigation that has started but isn't in the browser history yet. */
let pending: { pathname: string; state: unknown } | null = null;

const announce = (href: string, state: unknown) => {
  pending = { pathname: new URL(href, window.location.href).pathname, state: state ?? null };
};

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useLocation() {
  const pathname = usePathname();
  const state: unknown =
    typeof window === "undefined"
      ? null
      : pending?.pathname === pathname
        ? pending.state
        : (window.history.state?.usr ?? null);
  return { pathname, state };
}

/** Moves the pending state into the new history entry, so refresh and back/forward keep it. Used once per side, in its frame. */
export function useCommitLocationState() {
  const pathname = usePathname();
  useIsomorphicLayoutEffect(() => {
    if (pending?.pathname !== pathname || window.location.pathname !== pathname) return;
    window.history.replaceState({ ...window.history.state, usr: pending.state }, "");
    pending = null;
  }, [pathname]);
}

/** The page is scrolled to the top by usePageFrame when the path changes, not by Next, so query changes don't scroll. */
export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to: string, { replace = false, state }: NavigateOptions = {}) => {
      announce(to, state);
      if (replace) router.replace(to, { scroll: false });
      else router.push(to, { scroll: false });
    },
    [router],
  );
}

export function Navigate({ to, replace, state }: { to: string } & NavigateOptions) {
  const navigate = useNavigate();
  const options = useRef({ replace, state });
  useEffect(() => navigate(to, options.current), [navigate, to]);
  return null;
}

type LinkProps = Omit<ComponentProps<typeof NextLink>, "href" | "scroll" | "onNavigate"> & { to: string; state?: unknown };

export function Link({ to, state, ...props }: LinkProps) {
  return <NextLink {...props} href={to} scroll={false} onNavigate={() => announce(to, state)} />;
}

export function useSearchParams() {
  const current = useNextSearchParams();
  const params = useMemo(() => new URLSearchParams(current.toString()), [current]);
  const setParams = useCallback((next: URLSearchParams | Record<string, string>, { replace = false }: { replace?: boolean } = {}) => {
    const query = new URLSearchParams(next).toString();
    const url = window.location.pathname + (query ? `?${query}` : "");
    // Next keeps useSearchParams in step with these calls, without asking the server for the page again.
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }, []);
  return [params, setParams] as const;
}
