import { useCallback, useEffect, useRef, useState } from "react";

/** Loads something when the screen opens. `set` replaces it after a change. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, set] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [round, setRound] = useState(0);
  const latest = useRef(load);

  useEffect(() => {
    let current = true;
    latest.current().then(
      (value) => {
        if (!current) return;
        set(value);
        setError(null);
      },
      (problem: unknown) => current && setError(problem),
    );
    return () => {
      current = false;
    };
  }, [round]);

  const retry = useCallback(() => {
    setError(null);
    setRound((n) => n + 1);
  }, []);
  return { data, set, error, retry };
}
