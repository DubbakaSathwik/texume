import { ApiError } from "@/lib/api/types";

/** Plain words for a problem, ready to show. */
export function explain(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Try again.";
  const [detail] = Object.values(error.fields);
  return detail ? `${error.message} ${detail}.` : error.message;
}

export const hasCode = (error: unknown, ...codes: string[]) =>
  error instanceof ApiError && codes.includes(error.code);
