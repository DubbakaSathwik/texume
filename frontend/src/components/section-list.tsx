"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Grip } from "./icons";
import { iconButton } from "./ui";

export type Row = {
  id: string;
  title: string;
  note?: string;
  on: boolean;
  /** Rows can only change places within the same group */
  group?: number;
};

/** A checklist whose rows can be moved by dragging, or with the arrow buttons. */
export function SectionList({
  rows,
  onToggle,
  onMove,
}: {
  rows: Row[];
  onToggle: (id: string, on: boolean) => void;
  onMove: (from: number, to: number) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState("");
  const [said, setSaid] = useState("");
  const focus = useRef("");

  // A moved row is put in a new place on the page, which can lose the keyboard focus.
  useEffect(() => {
    if (!focus.current) return;
    const button = list.current?.querySelector<HTMLButtonElement>(`[data-move="${focus.current}"]`);
    const other = button?.parentElement?.querySelector<HTMLButtonElement>(
      "[data-move]:not(:disabled)",
    );
    (button?.disabled ? other : button)?.focus();
    focus.current = "";
  }, [rows]);

  const can = (from: number, to: number) =>
    rows[from] !== undefined && rows[to] !== undefined && rows[from].group === rows[to].group;

  const step = (from: number, by: 1 | -1) => {
    if (!can(from, from + by)) return;
    focus.current = `${rows[from]!.id}:${by}`;
    setSaid(`${rows[from]!.title} is now number ${from + by + 1} of ${rows.length}`);
    onMove(from, from + by);
  };

  const drag = (y: number) => {
    const from = rows.findIndex((row) => row.id === dragging);
    const places = [...(list.current?.children ?? [])].map((row) => row.getBoundingClientRect());
    const middle = (i: number) => places[i]!.top + places[i]!.height / 2;
    if (can(from, from - 1) && y < middle(from - 1)) onMove(from, from - 1);
    else if (can(from, from + 1) && y > middle(from + 1)) onMove(from, from + 1);
  };

  return (
    <>
      <ul ref={list}>
        {rows.map((row, i) => (
          <li
            key={row.id}
            className={`flex min-h-56 items-center gap-4 border-b border-hairline transition-colors ${
              dragging === row.id ? "bg-cream" : ""
            }`}
          >
            <span
              aria-hidden
              title="Drag to move"
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                setDragging(row.id);
              }}
              onPointerMove={(event) => dragging && drag(event.clientY)}
              onPointerUp={() => setDragging("")}
              onPointerCancel={() => setDragging("")}
              className="flex h-44 w-28 flex-none cursor-grab touch-none items-center text-taupe"
            >
              <Grip />
            </span>
            <label className="flex min-h-56 min-w-0 flex-1 items-center gap-14 text-[17px] font-semibold">
              <input
                type="checkbox"
                checked={row.on}
                onChange={(event) => onToggle(row.id, event.target.checked)}
                className="size-22 flex-none accent-umber"
              />
              <span className="min-w-0 leading-[1.3] wrap-anywhere">
                {row.title}
                {row.note && (
                  <span className="block text-[14px] font-normal text-muted">{row.note}</span>
                )}
              </span>
            </label>
            <span className="flex flex-none">
              <button
                type="button"
                data-move={`${row.id}:-1`}
                aria-label={`Move ${row.title} up`}
                disabled={!can(i, i - 1)}
                onClick={() => step(i, -1)}
                className={`${iconButton} disabled:opacity-25`}
              >
                <ArrowUp size={18} />
              </button>
              <button
                type="button"
                data-move={`${row.id}:1`}
                aria-label={`Move ${row.title} down`}
                disabled={!can(i, i + 1)}
                onClick={() => step(i, 1)}
                className={`${iconButton} disabled:opacity-25`}
              >
                <ArrowDown size={18} />
              </button>
            </span>
          </li>
        ))}
      </ul>
      <p role="status" className="sr-only">
        {said}
      </p>
    </>
  );
}
