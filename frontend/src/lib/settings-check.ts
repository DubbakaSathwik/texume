/** What is wrong with the build settings, or "" when they are fine. */
export function settingsProblem(env: Record<string, string | undefined>): string {
  const api = env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (!api) return "Missing setting: NEXT_PUBLIC_API_BASE_URL";
  if (api === "same-origin") return ""; // the backend also serves the site
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(api);
  if (!local && !/^https:\/\/[^/\s]+$/.test(api))
    return "NEXT_PUBLIC_API_BASE_URL must look like https://example.com, with nothing after it";
  return "";
}
