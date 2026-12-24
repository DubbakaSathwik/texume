"use client";

import { useState } from "react";
import { move } from "@/lib/section-plan";
import { arrange, texSections } from "@/lib/tex-files";
import { Dialog } from "./dialog";
import { SectionList, type Row } from "./section-list";
import { Button, ButtonLink } from "./ui";

/** Moves and removes the sections of the finished document. Your own edits stay in them. */
export function SectionsDialog({
  tex,
  busy,
  fillLink,
  onApply,
  onClose,
}: {
  tex: string;
  busy: boolean;
  fillLink: string;
  onApply: (tex: string) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    texSections(tex).map(({ id, title, column }) => ({
      id: String(id),
      title,
      on: true,
      group: column,
    })),
  );
  const next = arrange(
    tex,
    rows.filter((row) => row.on).map((row) => Number(row.id)),
  );
  return (
    <Dialog title="Sections" onClose={onClose}>
      {rows.length ? (
        <>
          <p className="text-[15px] leading-[1.5] text-muted">
            Change the order, or untick what you do not want. Your text stays as it is.
          </p>
          <SectionList
            rows={rows}
            onToggle={(id, on) => setRows(rows.map((r) => (r.id === id ? { ...r, on } : r)))}
            onMove={(from, to) => setRows((all) => move(all, from, to))}
          />
        </>
      ) : (
        <p className="text-[15px] leading-[1.5] text-muted">Your resume has no sections yet.</p>
      )}
      <div className="flex flex-wrap gap-10">
        {rows.length > 0 && (
          <Button look="dark" disabled={busy || next === tex} onClick={() => onApply(next)}>
            Apply
          </Button>
        )}
        <ButtonLink href={fillLink}>Add a section</ButtonLink>
      </div>
      <p className="text-[14px] leading-[1.5] text-muted">
        Adding a section fills the resume again from your details, so changes you made only in the
        code are replaced. You can undo that.
      </p>
    </Dialog>
  );
}
