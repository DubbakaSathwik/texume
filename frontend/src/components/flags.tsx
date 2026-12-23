import type { Flag } from "@/lib/api";
import { Alert } from "./icons";

const WHY: Record<string, (flag: Flag) => string> = {
  not_in_your_text: (f) => `Not found in your text: ${f.values.join(", ")}`,
  not_placed: () => "Left out of the result",
  removed_characters: (f) => `Cannot be printed: ${f.values.join(" ")}`,
};

/** Details the user should look at before trusting the result. */
export function Flags({ flags, title = "Check these" }: { flags: Flag[]; title?: string }) {
  if (!flags.length) return null;
  return (
    <section aria-label={title} className="rounded-[10px] bg-highlight px-14 py-12 text-[15px]">
      <h3 className="flex items-center gap-8 font-semibold">
        <Alert size={18} />
        {title}
      </h3>
      <ul className="flex flex-col gap-8 pt-8">
        {flags.map((flag, i) => (
          <li key={i} className="leading-[1.4]">
            <span className="wrap-anywhere">{flag.text.replace(/^#+ /, "")}</span>
            <span className="block text-[14px] text-muted">
              {(WHY[flag.kind] ?? (() => "Please check"))(flag)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
