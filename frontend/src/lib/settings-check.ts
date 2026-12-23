const NEEDED = [
  "NEXT_PUBLIC_API_BASE_URL",
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
];

/** What is wrong with the build settings, or "" when they are fine. */
export function settingsProblem(env: Record<string, string | undefined>): string {
  const missing = NEEDED.filter((name) => !env[name]?.trim());
  if (missing.length) return `Missing settings: ${missing.join(", ")}`;
  const api = env.NEXT_PUBLIC_API_BASE_URL!;
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(api);
  if (!local && !/^https:\/\/[^/\s]+$/.test(api))
    return "NEXT_PUBLIC_API_BASE_URL must look like https://example.com, with nothing after it";
  if (!local && env.NEXT_PUBLIC_FIREBASE_EMULATOR)
    return "NEXT_PUBLIC_FIREBASE_EMULATOR is for local work only; it accepts anyone";
  return "";
}
