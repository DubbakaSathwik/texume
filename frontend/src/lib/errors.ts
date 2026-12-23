import { ApiError } from "@/lib/api";

/** Plain words for a problem, ready to show. */
export function explain(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Try again.";
  if (error.status === 0) return "You are offline. Check your connection and try again.";
  return error.message;
}

export const hasCode = (error: unknown, ...codes: string[]) =>
  error instanceof ApiError && codes.includes(error.code);
