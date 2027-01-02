"use client";
import axios, { type AxiosInstance } from "axios";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Role } from "@shared/schemas";
import { forgetLoaded } from "@/lib/useLoad";
import { ASK_AGAIN_MS, farmApi, shopApi, whenSignedOut } from "@/services/api";

type Status = "loading" | "in" | "out" | "unreachable";
type Session<User> = {
  status: Status;
  user: User | null;
  signedIn: (user: User) => void;
  signOut: () => Promise<void>;
  /** They chose to sign out, so the next person starts at the first page. */
  left: boolean;
  /** Asks the server again who is signed in. */
  check: () => void;
};

/** Who is signed in on one side of the app. The two sides know nothing of each other. */
function makeSession<User>(api: AxiosInstance) {
  const Context = createContext<Session<User> | null>(null);

  function Provider({ children }: { children: ReactNode }) {
    const [{ status, user, left = false }, set] = useState<{ status: Status; user: User | null; left?: boolean }>({ status: "loading", user: null });

    const signedIn = useCallback((next: User) => set({ status: "in", user: next }), []);
    const signOut = useCallback(async () => {
      await api.post("/auth/logout");
      if (api === farmApi) forgetLoaded();
      set({ status: "out", user: null, left: true });
    }, []);
    const ask = useCallback(() => {
      api.get<{ user: User }>("/auth/session")
        .then(({ data }) => signedIn(data.user))
        // Only treat it as signed out when the server said so, not when the connection dropped.
        .catch((err) => set({ status: axios.isAxiosError(err) && err.response?.status === 401 ? "out" : "unreachable", user: null }));
    }, [signedIn]);
    const check = useCallback(() => {
      set({ status: "loading", user: null });
      ask();
    }, [ask]);

    useEffect(() => {
      whenSignedOut(api, () => {
        if (api === farmApi) forgetLoaded();
        set({ status: "out", user: null });
      });
      ask();
    }, [ask]);

    // Once the connection is back, the page opens by itself.
    useEffect(() => {
      if (status !== "unreachable") return;
      const timer = setInterval(ask, ASK_AGAIN_MS);
      return () => clearInterval(timer);
    }, [status, ask]);

    const value = useMemo(() => ({ status, user, signedIn, signOut, left, check }), [status, user, signedIn, signOut, left, check]);
    return <Context.Provider value={value}>{children}</Context.Provider>;
  }

  function useSession() {
    const session = useContext(Context);
    if (!session) throw new Error("This page is outside its side's layout");
    return session;
  }
  return [Provider, useSession] as const;
}

/** `photo` is the photo's version, for photoUrl, or null when they have none. */
export type StaffUser = { id: string; name: string; email: string | null; phone: string | null; role: Role; mustChangePassword: boolean; photo: string | null };
export type CustomerUser = { name: string; phone: string };

export const [StaffProvider, useStaff] = makeSession<StaffUser>(farmApi);
export const [CustomerProvider, useCustomer] = makeSession<CustomerUser>(shopApi);
