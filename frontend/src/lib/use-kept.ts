import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { readDraft } from "./drafts";
import { useAutosave } from "./use-autosave";

/** Unfinished work as the server knows it. A page must open even when this cannot be read. */
export const fetchKept = (key: string) => api.draft(key).catch(() => "");

/** Text that is not part of anything yet, kept in this browser and online for 30 days. */
export function useKept(key: string, saved: string) {
  const [first] = useState(() => readDraft(key, saved)); // typed here, but never sent
  const [text, show] = useState(first?.text ?? saved);
  const autosave = useAutosave({
    draft: key,
    revision: () => 0,
    save: (value) => api.saveDraft(key, value),
  });
  const { change, flush } = autosave;
  useEffect(() => {
    if (first) change(first.text);
  }, [first, change]);
  const set = useCallback(
    (value: string) => {
      show(value);
      change(value);
    },
    [change],
  );
  /** The work is done, so nothing needs keeping. */
  const clear = useCallback(() => {
    set("");
    return flush();
  }, [set, flush]);
  return { text, set, show, clear, autosave };
}

/** The same for the fields of a form. `start` is used until something is typed. */
export function useKeptForm<T extends object>(key: string, saved: string, start: T) {
  const kept = useKept(key, saved);
  const { text, set } = kept;
  const value = useMemo<T>(() => {
    try {
      return text ? { ...start, ...(JSON.parse(text) as Partial<T>) } : start;
    } catch {
      return start;
    }
  }, [text, start]);
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const update = useCallback(
    (change: Partial<T>) => {
      latest.current = { ...latest.current, ...change };
      set(JSON.stringify(latest.current));
    },
    [set],
  );
  return { value, update, clear: kept.clear, autosave: kept.autosave, found: text !== "" };
}
