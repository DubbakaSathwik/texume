"use client";

import type { ReactNode } from "react";
import type { Me } from "@/lib/api";
import { explain } from "@/lib/errors";
import { useMe, useWaking } from "@/lib/session";
import { Button, Problem, WaitingBar, Wordmark } from "./ui";

const STARTING = "It sleeps when nobody is using it. This can take about a minute.";

/** Full-page wait. A sleeping free server needs about a minute, so it says so. */
export function Loading({ label = "Loading" }: { label?: string }) {
  const waking = useWaking();
  return (
    <main className="mx-auto flex min-h-dvh max-w-420 flex-col justify-center gap-18 px-24">
      <Wordmark />
      <div role="status" className="text-[18px] font-semibold">
        {waking ? "Starting the server" : label}
        {waking && (
          <span className="block pt-4 text-[15px] font-normal text-muted">{STARTING}</span>
        )}
      </div>
      <WaitingBar />
    </main>
  );
}

/** The same message over a page that is already open. */
export function WakingNote() {
  if (!useWaking()) return null;
  return (
    <div
      role="status"
      className="up fixed inset-x-24 bottom-24 z-30 mx-auto max-w-420 rounded-[12px] bg-umber px-18 py-14 text-[15px] leading-[1.45] text-ground shadow-panel"
    >
      <b className="font-semibold">Starting the server.</b> {STARTING}
    </div>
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
  return (
    <>
      {children(me)}
      <WakingNote />
    </>
  );
}
