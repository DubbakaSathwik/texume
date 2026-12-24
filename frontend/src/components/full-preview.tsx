"use client";

import { useEffect, useRef, useState } from "react";
import { Close, Minus, Plus } from "./icons";
import { PdfView } from "./pdf-view";
import { Button, iconButton, Segmented } from "./ui";

const ZOOMS = [50, 75, 100, 125, 150, 200];

/** The print layout: whole A4 pages, over everything else. */
export function FullPreview({
  blob,
  printing,
  onPrint,
  onDownload,
  onClose,
}: {
  blob: Blob;
  printing: boolean;
  onPrint: () => void;
  onDownload: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [fit, setFit] = useState<"page" | "width">("page");
  const [zoom, setZoom] = useState(2); // in ZOOMS

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const base = fit === "page" ? "min(100%, (100dvh - 150px) * 210 / 297)" : "min(100%, 1100px)";
  const step = (by: number) => setZoom((now) => Math.min(Math.max(now + by, 0), ZOOMS.length - 1));

  return (
    <dialog
      ref={ref}
      aria-label="Full-screen preview"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none flex-col bg-cream p-0 text-ink open:flex"
    >
      <div className="flex flex-none flex-wrap items-center justify-center gap-x-12 gap-y-8 bg-ground px-14 py-10 web:justify-between web:px-20">
        <div className="flex items-center gap-8">
          <Segmented
            label="Page size on screen"
            options={[
              { value: "page", label: "Whole page" },
              { value: "width", label: "Fit width" },
            ]}
            value={fit}
            onChange={(value) => {
              setFit(value);
              setZoom(2);
            }}
          />
          <span className="flex items-center">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoom === 0}
              onClick={() => step(-1)}
              className={`${iconButton} disabled:opacity-40`}
            >
              <Minus />
            </button>
            <span role="status" className="w-44 text-center text-[14px] tabular-nums">
              {ZOOMS[zoom]}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoom === ZOOMS.length - 1}
              onClick={() => step(1)}
              className={`${iconButton} disabled:opacity-40`}
            >
              <Plus />
            </button>
          </span>
        </div>
        <div className="flex items-center gap-8">
          <Button disabled={printing} onClick={onPrint}>
            {printing ? "Preparing" : "Print"}
          </Button>
          <Button look="dark" onClick={onDownload}>
            Download PDF
          </Button>
          <button
            type="button"
            aria-label="Close full screen"
            onClick={onClose}
            className={iconButton}
          >
            <Close />
          </button>
        </div>
      </div>
      <div
        role="region"
        aria-label="Pages"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto px-14 py-24 web:px-32"
      >
        <div className="mx-auto" style={{ width: `calc(${base} * ${ZOOMS[zoom]! / 100})` }}>
          <PdfView blob={blob} label="Print layout" scale={3} numbered />
        </div>
      </div>
    </dialog>
  );
}
