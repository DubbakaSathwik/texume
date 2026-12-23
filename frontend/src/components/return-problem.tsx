"use client";

import { explain } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { Dialog } from "./dialog";

/** Shown when coming back from Google's page did not work. */
export function ReturnProblem() {
  const { returnProblem, clearReturnProblem } = useSession();
  if (returnProblem === null) return null;
  return (
    <Dialog title="Sign-in did not work" onClose={clearReturnProblem}>
      <p role="alert" className="text-[16px] leading-[1.5]">
        {explain(returnProblem)}
      </p>
    </Dialog>
  );
}
