import { useCallback, useEffect, useState } from "react";
import type { AxiosInstance } from "axios";
import { errorMessage } from "@/services/api";

/** Loads one address. While reloading, the last data stays on screen. */
export function useLoad<T>(api: AxiosInstance, url: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: "" });
  const reload = useCallback(async () => {
    if (!url) return;
    try {
      const { data } = await api.get<T>(url);
      setState({ data, error: "" });
    } catch (err) {
      setState((s) => ({ ...s, error: errorMessage(err) }));
    }
  }, [api, url]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { ...state, reload };
}
