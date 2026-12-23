"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { api, watchWaking, type Me } from "@/lib/api";
import { openDrafts } from "./drafts";
import { hasCode } from "./errors";

type State =
  { status: "loading" } | { status: "failed"; error: unknown } | { status: "ready"; me: Me | null };

type Session = {
  state: State;
  /** Reads the account again, for example after the profile is saved. */
  refresh: () => Promise<Me | null>;
  /** Tries again after the first load failed. */
  retry: () => void;
  signIn: (how: "signUp" | "signIn", email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Context = createContext<Session | null>(null);
const home = (me: Me | null) => (me?.profile ? "/templates" : "/create-profile");

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const router = useRouter();
  const busy = useRef(false); // signing in or out in this tab

  const refresh = useCallback(async () => {
    const person = api.user();
    if (person) openDrafts(person);
    const me = await api.me();
    setState({ status: "ready", me });
    return me;
  }, []);

  const load = useCallback(
    () =>
      refresh().catch((error: unknown) =>
        setState(
          hasCode(error, "sign_in_required")
            ? { status: "ready", me: null } // the session ended since the last visit
            : { status: "failed", error },
        ),
      ),
    [refresh],
  );

  useEffect(() => {
    api.wake().catch(() => {}); // a head start; requests wait for it and report problems
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    let known: string | null | undefined;
    return api.watchUser((person) => {
      const before = known;
      known = person;
      if (before === undefined || before === person || busy.current) return;
      if (!person) setState({ status: "ready", me: null });
      else if (before)
        location.reload(); // somebody else: start clean
      else void load();
    });
  }, [load]);

  const session = useMemo<Session>(
    () => ({
      state,
      refresh,
      retry: () => {
        setState({ status: "loading" });
        void load();
      },
      signIn: async (how, email, password) => {
        busy.current = true;
        try {
          await api[how](email, password);
          router.push(home(await refresh()));
        } finally {
          busy.current = false;
        }
      },
      signOut: async () => {
        busy.current = true;
        try {
          await api.signOut();
          openDrafts("");
          setState({ status: "ready", me: null });
          router.push("/");
        } finally {
          busy.current = false;
        }
      },
    }),
    [state, refresh, load, router],
  );

  return <Context value={session}>{children}</Context>;
}

export function useSession(): Session {
  const session = useContext(Context);
  if (!session) throw new Error("useSession needs SessionProvider");
  return session;
}

let waking = false;
const subscribe = (changed: () => void) =>
  watchWaking((now) => {
    waking = now;
    changed();
  });

/** True while a sleeping server is taking its time to start. */
export const useWaking = () =>
  useSyncExternalStore(
    subscribe,
    () => waking,
    () => false,
  );

/** The signed-in user on a private screen. Sends everyone else to the right place. */
export function useMe(): { me: Me | null; error: unknown; retry: () => void } {
  const { state, retry } = useSession();
  const router = useRouter();
  const path = usePathname();
  const me = state.status === "ready" ? state.me : null;
  const away =
    state.status !== "ready"
      ? null
      : !me
        ? "/"
        : !me.profile && !path.startsWith("/create-profile")
          ? "/create-profile"
          : null;

  useEffect(() => {
    if (away) router.replace(away);
  }, [away, router]);

  return {
    me: away ? null : me,
    error: state.status === "failed" ? state.error : null,
    retry,
  };
}
