import { useCallback, useEffect, useRef, useState } from "react";
import { autoSaveOn, useAutoSaveOn } from "./auto-save";
import { clearDraft, writeDraft } from "./drafts";

export type SaveState = "saved" | "waiting" | "saving" | "failed";

type Target = {
  /** Where unsaved text waits in this browser */
  draft: string;
  /** The server's revision that the text is based on */
  revision: () => number;
  save: (text: string) => Promise<void>;
};

const WAIT = 900;

/**
 * Saves text shortly after typing stops, one request at a time.
 * A failed save keeps the text. It is tried again on the next change, when the connection
 * returns, or when the page is next opened. With auto-save switched off, text waits in this
 * browser until `flush`, which every button that needs the text calls first.
 */
export function useAutosave(target: Target) {
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState<unknown>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const on = useAutoSaveOn();
  const text = useRef<string | null>(null); // what still needs saving
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = useRef<Promise<boolean> | null>(null);
  const latest = useRef(target);
  useEffect(() => {
    latest.current = target;
  });

  /** Saves now. Resolves to false when something could not be saved. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    // Without this, the work below would end before its promise is stored in `running`.
    if (!running.current && text.current === null) return Promise.resolve(true);
    running.current ??= (async () => {
      const { draft, revision } = latest.current;
      try {
        while (text.current !== null) {
          const sending: string = text.current;
          setState("saving");
          await latest.current.save(sending);
          if (text.current === sending) {
            text.current = null;
            clearDraft(draft);
          } else if (text.current !== null)
            writeDraft(draft, { text: text.current, revision: revision() });
        }
        setState("saved");
        setSavedAt(new Date());
        setError(null);
        return true;
      } catch (problem) {
        setState("failed");
        setError(problem);
        return false;
      } finally {
        running.current = null;
      }
    })();
    return running.current;
  }, []);

  const change = useCallback(
    (value: string) => {
      text.current = value;
      const { draft, revision } = latest.current;
      writeDraft(draft, { text: value, revision: revision() });
      setState("waiting");
      clearTimeout(timer.current);
      if (autoSaveOn()) timer.current = setTimeout(() => void flush(), WAIT);
    },
    [flush],
  );

  /** Forgets unsaved text, for example after loading a newer version. */
  const drop = useCallback(() => {
    clearTimeout(timer.current);
    text.current = null;
    clearDraft(latest.current.draft);
    setState("saved");
    setError(null);
  }, []);

  useEffect(() => {
    const online = () => text.current !== null && autoSaveOn() && void flush();
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("online", online);
      if (text.current !== null && autoSaveOn()) void flush(); // moving to another screen
    };
  }, [flush]);

  useEffect(() => {
    if (on && text.current !== null) void flush(); // just switched on
    if (!on) clearTimeout(timer.current);
  }, [on, flush]);

  /** True while some text is not on the server yet. */
  const pending = useCallback(() => text.current !== null, []);

  return { state, error, savedAt, change, flush, drop, pending };
}
