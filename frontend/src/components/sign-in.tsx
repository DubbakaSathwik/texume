"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { explain, hasCode } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { Dialog } from "./dialog";
import { WakingNote } from "./gate";
import { Button } from "./ui";

/** Signs in, or goes straight to the app when the visitor is already signed in. */
export function SignIn({ children, className }: { children: ReactNode; className: string }) {
  const { state, signIn } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const me = state.status === "ready" ? state.me : null;

  const start = async () => {
    if (me) return router.push(me.profile ? "/templates" : "/create-profile");
    setBusy(true);
    setFailure("");
    try {
      await signIn();
    } catch (error) {
      if (!hasCode(error, "cancelled")) setFailure(explain(error));
    }
    setBusy(false);
  };

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => void start()}
        className={`btn inline-flex items-center justify-center font-semibold disabled:opacity-70 ${className}`}
      >
        {me ? "Open Texume" : busy ? "Signing in" : children}
      </button>
      {busy && <WakingNote />}
      {failure && (
        <Dialog title="Sign-in did not work" onClose={() => setFailure("")}>
          <p role="alert" className="text-[16px] leading-[1.5]">
            {failure}
          </p>
          <Button look="gold" onClick={() => void start()}>
            Try again
          </Button>
        </Dialog>
      )}
    </>
  );
}
