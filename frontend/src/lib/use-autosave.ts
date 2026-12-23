import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "saved" | "waiting" | "saving" | "failed";

/**
 * Saves text shortly after typing stops, one request at a time.
 * A failed save keeps the text and is tried again on the next change, or when the
 * connection returns.
 */
export function useAutosave(save: (text: string) => Promise<void>, wait = 900) {
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState<unknown>(null);
  const text = useRef<string | null>(null); // what still needs saving
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = useRef<Promise<boolean> | null>(null);
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });

  /** Saves now. Resolves to false when something could not be saved. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    // Without this, the work below would end before its promise is stored in `running`.
    if (!running.current && text.current === null) return Promise.resolve(true);
    running.current ??= (async () => {
      try {
        while (text.current !== null) {
          const sending: string = text.current;
          setState("saving");
          await latest.current(sending);
          if (text.current === sending) text.current = null;
        }
        setState("saved");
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
      setState("waiting");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), wait);
    },
    [flush, wait],
  );

  /** Forgets unsaved text, for example after loading a newer version. */
  const drop = useCallback(() => {
    clearTimeout(timer.current);
    text.current = null;
    setState("saved");
    setError(null);
  }, []);

  useEffect(() => {
    const online = () => text.current !== null && void flush();
    const leaving = (event: BeforeUnloadEvent) => {
      if (text.current !== null) event.preventDefault();
    };
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", leaving);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", leaving);
      if (text.current !== null) void flush(); // moving to another screen
    };
  }, [flush]);

  return { state, error, change, flush, drop };
}
