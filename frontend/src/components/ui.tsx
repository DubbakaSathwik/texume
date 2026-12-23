import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Alert } from "./icons";

const LOOKS = {
  gold: "bg-gold text-ink px-22 text-[16px]",
  quiet: "bg-cream text-ink px-18 text-[15px]",
  dark: "bg-umber text-ground px-18 text-[15px]",
  danger: "bg-cream text-danger px-18 text-[15px]",
};

const base =
  "btn box-border min-h-48 inline-flex items-center justify-center gap-9 rounded-[11px] font-semibold no-underline text-center disabled:opacity-60";

type Look = { look?: keyof typeof LOOKS };

export function Button({
  look = "quiet",
  className = "",
  ...rest
}: ComponentProps<"button"> & Look) {
  return <button type="button" {...rest} className={`${base} ${LOOKS[look]} ${className}`} />;
}

export function ButtonLink({
  look = "quiet",
  className = "",
  ...rest
}: ComponentProps<typeof Link> & Look) {
  return <Link {...rest} className={`${base} ${LOOKS[look]} ${className}`} />;
}

export const iconButton =
  "btn size-44 rounded-[11px] inline-flex flex-none items-center justify-center text-ink";

/** A picker for one or more files that looks like a button. */
export function FileButton({
  children,
  onFile,
  className = "",
  ...input
}: { children: ReactNode; onFile: (file: File) => void; className?: string } & Omit<
  ComponentProps<"input">,
  "children" | "className" | "onChange" | "type"
>) {
  return (
    <label className={`file-button btn relative ${className}`}>
      {children}
      <input
        {...input}
        type="file"
        className="absolute inset-0 size-full cursor-pointer text-[0] opacity-0"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // so the same file can be picked again
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

export const Wordmark = ({ className = "" }: { className?: string }) => (
  <span
    className={`text-[28px] leading-none font-bold tracking-[-0.045em] web:text-[34px] ${className}`}
  >
    Texume
  </span>
);

export const Tag = ({ children }: { children: ReactNode }) => (
  <span className="pop rounded-[7px] bg-gold px-9 py-4 text-[13px] font-semibold">{children}</span>
);

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; code?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-[12px] bg-cream p-3">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-44 rounded-[9px] px-13 transition-colors duration-300 web:px-16 ${
            option.value === value ? "bg-paper" : ""
          } ${option.code ? "font-code text-[13px] font-medium" : "text-[14px] font-semibold"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A thin line for work of unknown length. */
export const WaitingBar = ({ onDark = false }: { onDark?: boolean }) => (
  <div aria-hidden className={`h-4 ${onDark ? "bg-taupe" : "bg-hairline"}`}>
    <div className="waiting h-4 bg-gold" />
  </div>
);

/** Says what went wrong and what to do next. */
export function Problem({
  children,
  action,
  onDark = false,
}: {
  children: ReactNode;
  action?: ReactNode;
  onDark?: boolean;
}) {
  return (
    <div
      role="alert"
      className={`up flex flex-wrap items-center gap-x-14 gap-y-8 rounded-[10px] px-14 py-10 text-[15px] leading-[1.45] ${
        onDark ? "bg-ground text-ink" : "bg-cream"
      }`}
    >
      <span className="flex min-w-0 flex-[1_1_200px] items-start gap-9">
        <Alert className="mt-1 text-danger" />
        <span className="min-w-0 wrap-anywhere">{children}</span>
      </span>
      {action}
    </div>
  );
}

export const textLink =
  "min-h-44 inline-flex items-center text-[15px] font-semibold underline decoration-mauve decoration-[1.5px] underline-offset-6 hover:decoration-ink";
