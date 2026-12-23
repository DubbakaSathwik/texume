/** "3 minutes ago", in plain words. */
export function ago(when: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(when)) / 60_000));
  if (minutes < 1) return "just now";
  const [amount, unit] =
    minutes < 60
      ? [minutes, "minute"]
      : minutes < 1440
        ? [Math.floor(minutes / 60), "hour"]
        : [Math.floor(minutes / 1440), "day"];
  return `${amount} ${unit}${amount === 1 ? "" : "s"} ago`;
}
