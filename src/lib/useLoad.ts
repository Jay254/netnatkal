import { useCallback, useEffect, useRef, useState } from "react";
import type { AxiosInstance } from "axios";
import { ASK_AGAIN_MS, errorMessage, isUnreachable } from "@/services/api";

/** Loads one address. While reloading, the last data stays on screen. If it can't be reached, asks again by itself. */
export function useLoad<T>(api: AxiosInstance, url: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string; unreachable?: number }>({ data: null, error: "" });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!url) return;
    // A slow answer to an earlier question must not replace a newer one.
    const turn = ++latest.current;
    try {
      const { data } = await api.get<T>(url);
      if (turn === latest.current) setState({ data, error: "" });
    } catch (err) {
      if (turn === latest.current) setState((s) => ({ ...s, error: errorMessage(err), unreachable: isUnreachable(err) ? turn : undefined }));
    }
  }, [api, url]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const { data, error, unreachable } = state;
  useEffect(() => {
    if (!unreachable) return;
    const timer = setTimeout(() => void reload(), ASK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [unreachable, reload]);
  return { data, error, reload };
}
