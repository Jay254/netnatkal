import { useCallback, useEffect, useRef, useState } from "react";
import type { AxiosInstance } from "axios";
import { ASK_AGAIN_MS, errorMessage, farmApi, isUnreachable } from "@/services/api";

/* What the staff side loaded before, so a page somebody comes back to opens at once and is brought up to date behind it.
   Only in memory, and gone when they sign out: the next person must not see it. */
const loadedBefore = new Map<string, unknown>();
let round = 0;
export function forgetLoaded() {
  round++;
  loadedBefore.clear();
}

/** Loads one address. While reloading, the last data stays on screen. If it can't be reached, asks again by itself.
    `fresh` never starts with what was loaded before: for pages where money is counted. */
export function useLoad<T>(api: AxiosInstance, url: string | null, { fresh = false }: { fresh?: boolean } = {}) {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string; unreachable?: number }>({ url: null, data: null, error: "" });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!url) return;
    // A slow answer to an earlier question must not replace a newer one.
    const turn = ++latest.current;
    const asked = round;
    try {
      const { data } = await api.get<T>(url);
      if (api === farmApi && asked === round) loadedBefore.set(url, data);
      if (turn === latest.current) setState({ url, data, error: "" });
    } catch (err) {
      if (turn === latest.current) setState((s) => ({ ...s, error: errorMessage(err), unreachable: isUnreachable(err) ? turn : undefined }));
    }
  }, [api, url]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const { error, unreachable } = state;
  const before = url && api === farmApi && !fresh ? (loadedBefore.get(url) as T | undefined) : undefined;
  const data = state.url === url ? state.data : (before ?? state.data);
  useEffect(() => {
    if (!unreachable) return;
    const timer = setTimeout(() => void reload(), ASK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [unreachable, reload]);
  return { data, error, reload };
}
