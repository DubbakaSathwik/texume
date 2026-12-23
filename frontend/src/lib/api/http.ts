/** Sends requests to the backend: proof of sign-in, waking a sleeping server, clear errors. */
import { forget, session } from "./account";
import { ApiError } from "./types";

const SETTING = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
const BASE = SETTING === "same-origin" ? "" : SETTING;
const AWAKE_FOR = 10 * 60_000; // Render puts free services to sleep after 15 quiet minutes
const WAKE_LIMIT = 120_000;

type Listener = (waking: boolean) => void;
const listeners = new Set<Listener>();
/** Tells the page when the server is taking a while to start. */
export function watchWaking(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const offline = () =>
  new ApiError(0, "offline", "You are offline. Check your connection and try again.");

let lastAnswer = 0;
let waking: Promise<void> | null = null;

/** Makes sure the server is up before anything is sent, so that nothing is sent twice. */
export function wake(): Promise<void> {
  if (Date.now() - lastAnswer < AWAKE_FOR) return Promise.resolve();
  waking ??= startServer().finally(() => (waking = null));
  return waking;
}

async function startServer(): Promise<void> {
  const slow = setTimeout(() => listeners.forEach((tell) => tell(true)), 3000);
  try {
    const end = Date.now() + WAKE_LIMIT;
    for (let wait = 1000; Date.now() < end; wait = Math.min(wait * 1.6, 8000)) {
      if (!navigator.onLine) throw offline();
      try {
        const answer = await fetch(`${BASE}/health`, {
          signal: AbortSignal.timeout(Math.max(1000, end - Date.now())),
        });
        // Our own reply is JSON. Render's "waking up" page is not.
        if (answer.headers.get("content-type")?.includes("json")) {
          lastAnswer = Date.now();
          return;
        }
      } catch {
        // not up yet
      }
      await pause(wait);
    }
    throw new ApiError(0, "server_asleep", "The server did not start. Try again in a minute.");
  } finally {
    clearTimeout(slow);
    listeners.forEach((tell) => tell(false));
  }
}

type Options = {
  method?: string;
  json?: unknown;
  file?: File;
  /** how long to wait for the answer, in milliseconds */
  wait?: number;
  /** for signing in, when there is no session yet */
  open?: boolean;
};

async function send(path: string, options: Options, token?: string): Promise<Response> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.json !== undefined) headers["Content-Type"] = "application/json";
  if (options.file) headers["Content-Type"] = options.file.type || "application/octet-stream";
  try {
    return await fetch(`${BASE}/api/v1${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.file ?? (options.json === undefined ? undefined : JSON.stringify(options.json)),
      signal: AbortSignal.timeout(options.wait ?? 60_000),
    });
  } catch (error) {
    lastAnswer = 0;
    if (!navigator.onLine) throw offline();
    if ((error as Error).name === "TimeoutError")
      throw new ApiError(0, "timeout", "That took too long. Reload to see if it finished.");
    throw new ApiError(0, "unreachable", "The server could not be reached. Try again.");
  }
}

async function failure(response: Response): Promise<ApiError> {
  try {
    const { error } = (await response.json()) as {
      error: {
        code: string;
        message: string;
        fields?: Record<string, string>;
        details?: Record<string, unknown>;
      };
    };
    return new ApiError(response.status, error.code, error.message, error.fields, error.details);
  } catch {
    lastAnswer = 0; // not our reply: the server is probably restarting
    return new ApiError(503, "server_restarting", "The server is restarting. Try again.");
  }
}

export async function request(path: string, options: Options = {}): Promise<Response> {
  if (!navigator.onLine) throw offline();
  await wake();
  const token = options.open ? undefined : session()?.token;
  if (!token && !options.open) throw new ApiError(401, "sign_in_required", "Please sign in again.");
  const response = await send(path, options, token);
  if (response.status === 401 && token) forget(token); // unsaved text stays for the next sign-in
  if (!response.ok) throw await failure(response);
  lastAnswer = Date.now();
  return response;
}

export async function json<T>(path: string, options?: Options): Promise<T> {
  return (await (await request(path, options)).json()) as T;
}

/** PDFs come from a second service that also sleeps. Waits for it instead of failing. */
export async function pdf(path: string, method: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request(path, { method, wait: 200_000 });
    } catch (error) {
      const starting =
        error instanceof ApiError && ["compiler_starting", "compiler_busy"].includes(error.code);
      if (!starting || attempt >= 6) throw error;
      listeners.forEach((tell) => tell(true));
      await pause(attempt * 2500);
    } finally {
      listeners.forEach((tell) => tell(false));
    }
  }
}
