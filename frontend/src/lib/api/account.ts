/** Remembers who is signed in on this browser. The backend decides whether it still counts. */
type Session = { token: string; user_id: string };

const PLACE = "texume-session";
const listeners = new Set<() => void>();
let memory: string | null = null; // used when the browser refuses storage

function read(): string | null {
  try {
    return localStorage.getItem(PLACE);
  } catch {
    return memory;
  }
}

export function session(): Session | null {
  try {
    const found = JSON.parse(read() ?? "null") as Partial<Session> | null;
    return found?.token && found.user_id ? (found as Session) : null;
  } catch {
    return null;
  }
}

export function remember(next: Session | null) {
  memory = next && JSON.stringify(next);
  try {
    if (memory) localStorage.setItem(PLACE, memory);
    else localStorage.removeItem(PLACE);
  } catch {
    // kept in memory until the page closes
  }
  listeners.forEach((look) => look());
}

/** Forgets a session that the backend refused, unless a newer one has replaced it. */
export function forget(token: string) {
  if (session()?.token === token) remember(null);
}

/** Hears about signing in and out, here and in other tabs. */
export function watchUser(changed: (person: string | null) => void): () => void {
  const look = () => changed(session()?.user_id ?? null);
  const elsewhere = (event: StorageEvent) => {
    if (event.key === PLACE || event.key === null) look();
  };
  listeners.add(look);
  window.addEventListener("storage", elsewhere);
  look();
  return () => {
    listeners.delete(look);
    window.removeEventListener("storage", elsewhere);
  };
}
