"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, type Me } from "@/lib/api";

type State = { status: "loading" } | { status: "failed"; error: unknown } | SignedState;
type SignedState = { status: "ready"; me: Me | null };

type Session = {
  state: State;
  /** Reads the account again, for example after the profile is saved. */
  refresh: () => Promise<Me | null>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Context = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const router = useRouter();

  const refresh = useCallback(async () => {
    const me = await api.me();
    setState({ status: "ready", me });
    return me;
  }, []);

  useEffect(() => {
    let current = true;
    api.me().then(
      (me) => current && setState({ status: "ready", me }),
      (error: unknown) => current && setState({ status: "failed", error }),
    );
    return () => {
      current = false;
    };
  }, []);

  const session = useMemo<Session>(
    () => ({
      state,
      refresh,
      signIn: async () => {
        await api.signIn();
        const me = await refresh();
        router.push(me?.profile ? "/templates" : "/create-profile");
      },
      signOut: async () => {
        await api.signOut();
        setState({ status: "ready", me: null });
        router.push("/");
      },
    }),
    [state, refresh, router],
  );

  return <Context value={session}>{children}</Context>;
}

export function useSession(): Session {
  const session = useContext(Context);
  if (!session) throw new Error("useSession needs SessionProvider");
  return session;
}

/** The signed-in user on a private screen. Sends everyone else to the right place. */
export function useMe(): { me: Me | null; error: unknown; retry: () => void } {
  const { state, refresh } = useSession();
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
    retry: () => void refresh().catch(() => {}),
  };
}
