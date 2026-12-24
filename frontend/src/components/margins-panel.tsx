"use client";

import { useState, type FormEvent } from "react";
import type { Margins } from "@/lib/tex-files";
import { Button } from "./ui";

const READY: [string, Margins][] = [
  ["Narrow", { top: 10, right: 10, bottom: 10, left: 10 }],
  ["Normal", { top: 18, right: 18, bottom: 18, left: 18 }],
  ["Wide", { top: 25, right: 25, bottom: 25, left: 25 }],
];
const SIDES = ["top", "bottom", "left", "right"] as const;
const LEAST = 5;
const MOST = 60;

/** Sets the page margins. The dashed lines in the preview follow the numbers. */
export function MarginsPanel({
  now,
  value,
  busy,
  onChange,
  onApply,
  onClose,
}: {
  now: Margins;
  value: Margins;
  busy: boolean;
  onChange: (margins: Margins) => void;
  onApply: () => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState<Partial<Record<keyof Margins, string>>>({});
  const bad = SIDES.some((side) => !(value[side] >= LEAST && value[side] <= MOST));
  const same = SIDES.every((side) => value[side] === now[side]);
  const type = (side: keyof Margins, text: string) => {
    setTyped({ ...typed, [side]: text });
    onChange({ ...value, [side]: text.trim() === "" ? NaN : Number(text) });
  };
  return (
    <form
      aria-label="Page margins"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!bad && !same && !busy) onApply();
      }}
      className="up flex w-full max-w-560 flex-none flex-col gap-12 rounded-[12px] bg-ground p-16"
    >
      <div className="flex flex-wrap gap-8">
        {READY.map(([name, margins]) => (
          <button
            key={name}
            type="button"
            aria-pressed={SIDES.every((side) => value[side] === margins[side])}
            onClick={() => {
              setTyped({});
              onChange(margins);
            }}
            className="btn min-h-44 rounded-[11px] bg-cream px-14 text-[14px] font-semibold aria-pressed:bg-gold"
          >
            {name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-14 gap-y-10 web:grid-cols-4">
        {SIDES.map((side) => (
          <label key={side} className="flex flex-col gap-4 text-[14px] font-semibold capitalize">
            {side}
            <span className="flex items-center gap-6 font-normal text-muted normal-case">
              <input
                type="number"
                inputMode="decimal"
                min={LEAST}
                max={MOST}
                step="any"
                value={typed[side] ?? (Number.isNaN(value[side]) ? "" : value[side])}
                onChange={(event) => type(side, event.target.value)}
                className="field h-44 w-full min-w-0 rounded-[9px] border-[1.5px] border-hairline bg-paper px-10 text-[16px] text-ink"
              />
              mm
            </span>
          </label>
        ))}
      </div>
      {bad && (
        <p role="alert" className="text-[14px] text-danger">
          Use {LEAST} to {MOST} mm for each side.
        </p>
      )}
      <div className="flex gap-8">
        <Button look="dark" type="submit" disabled={bad || same || busy}>
          Apply margins
        </Button>
        <Button onClick={onClose}>Close</Button>
      </div>
    </form>
  );
}
