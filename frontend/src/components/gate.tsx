"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Me } from "@/lib/api";
import { explain } from "@/lib/errors";
import { useMe } from "@/lib/session";
import { Button, Problem, WaitingBar, Wordmark } from "./ui";

/** Full-page wait. A sleeping free server needs about a minute, so it says so. */
export function Loading({ label = "Loading" }: { label?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-420 flex-col justify-center gap-18 px-24">
      <Wordmark />
      <div role="status" className="text-[18px] font-semibold">
        {slow ? "Starting the server" : label}
        {slow && (
          <span className="block pt-4 text-[15px] font-normal text-muted">
            It sleeps when nobody is using it. This can take about a minute.
          </span>
        )}
      </div>
      <WaitingBar />
    </main>
  );
}

export function LoadFailed({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-460 flex-col justify-center gap-18 px-24">
      <Wordmark />
      <Problem action={<Button onClick={retry}>Try again</Button>}>{explain(error)}</Problem>
    </main>
  );
}

/** Shows a private screen once we know who is here. */
export function Gate({ children }: { children: (me: Me) => ReactNode }) {
  const { me, error, retry } = useMe();
  if (error) return <LoadFailed error={error} retry={retry} />;
  if (!me) return <Loading />;
  return children(me);
}
