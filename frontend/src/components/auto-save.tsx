"use client";

import { setAutoSave, useAutoSaveOn } from "@/lib/auto-save";
import type { useAutosave } from "@/lib/use-autosave";

export function AutoSaveSwitch() {
  const on = useAutoSaveOn();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setAutoSave(!on)}
      className="inline-flex min-h-44 flex-none items-center gap-8 text-[14px] font-semibold text-ink"
    >
      <span
        aria-hidden
        className={`flex h-20 w-34 items-center rounded-full p-2 transition-colors ${on ? "bg-umber" : "bg-taupe"}`}
      >
        <span
          className={`size-16 rounded-full bg-paper transition-transform ${on ? "translate-x-14" : ""}`}
        />
      </span>
      Auto-save
    </button>
  );
}

const linkLook =
  "min-h-44 font-semibold text-ink underline decoration-mauve underline-offset-4 disabled:opacity-60";

/** Says where the work is, and offers to save it when that does not happen by itself. */
export function SaveStatus({
  autosave,
  idle = "",
}: {
  autosave: ReturnType<typeof useAutosave>;
  /** Shown before anything has changed */
  idle?: string;
}) {
  const on = useAutoSaveOn();
  const { state, savedAt, flush } = autosave;
  const text =
    state === "saving" || (state === "waiting" && on)
      ? "Saving"
      : state === "waiting"
        ? "Not saved online yet"
        : state === "failed"
          ? "Not saved online. Kept in this browser"
          : savedAt
            ? `Saved at ${savedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
            : idle;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-12 text-[14px] text-muted">
      <span role="status">{text}</span>
      {(state === "failed" || (state === "waiting" && !on)) && (
        <button type="button" className={linkLook} onClick={() => void flush()}>
          Save now
        </button>
      )}
    </span>
  );
}
