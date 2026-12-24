"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Margins } from "@/lib/tex-files";
import { Problem } from "./ui";

const loadPdfJs = async () => {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return pdfjs;
};

/** Draws every page. At a scale of 1, one point of the PDF is one pixel. */
async function drawPages(blob: Blob, scale: number) {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({ data: await blob.arrayBuffer() });
  try {
    const file = await task.promise;
    const pages: HTMLCanvasElement[] = [];
    const words: string[] = [];
    for (let n = 1; n <= file.numPages; n++) {
      const page = await file.getPage(n);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      pages.push(canvas);
      const content = await page.getTextContent();
      words.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
    }
    return { pages, text: words.join("\n") };
  } finally {
    void task.destroy();
  }
}

/** Opens the browser's print window with only the resume's pages, at 300 dots per inch. */
export async function printPdf(blob: Blob) {
  const { pages } = await drawPages(blob, 300 / 72);
  const sheet = document.createElement("div");
  sheet.id = "print-pages"; // globals.css shows only this on paper
  sheet.append(...pages);
  document.body.append(sheet);
  // Some phones return from print() at once, so the pages stay until printing has ended.
  const done = () => sheet.remove();
  window.addEventListener("afterprint", done, { once: true });
  setTimeout(done, 120_000);
  window.print();
}

/** Shows every page of a PDF, with its text available to screen readers. */
export function PdfView({
  blob,
  label,
  scale = 2,
  numbered = false,
  margins = null,
}: {
  blob: Blob;
  label: string;
  scale?: number;
  numbered?: boolean;
  /** Drawn as dashed lines over each page */
  margins?: Margins | null;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    drawPages(blob, scale).then(
      ({ pages, text }) => {
        if (!current) return;
        const shown = pages.map((canvas, i) => {
          canvas.className = "block w-full bg-white shadow-sheet";
          const sheet = document.createElement("div");
          sheet.className = "relative";
          const guide = document.createElement("div");
          guide.className = "margin-guide";
          sheet.append(canvas, guide);
          if (!numbered) return sheet;
          const page = document.createElement("div");
          const number = document.createElement("p");
          number.className = "pt-8 text-center text-[13px] text-muted";
          number.textContent = `Page ${i + 1} of ${pages.length}`;
          page.append(sheet, number);
          return page;
        });
        holder.current?.replaceChildren(...shown); // all at once, so nothing flickers
        setText(text);
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [blob, scale, numbered]);

  return (
    <figure aria-label={label} className="w-full">
      <div
        ref={holder}
        aria-hidden
        className={`flex flex-col gap-22 ${margins ? "show-margins" : ""}`}
        style={
          margins
            ? ({
                "--guide": [
                  `${(margins.top / 297) * 100}%`,
                  `${(margins.right / 210) * 100}%`,
                  `${(margins.bottom / 297) * 100}%`,
                  `${(margins.left / 210) * 100}%`,
                ].join(" "),
              } as CSSProperties)
            : undefined
        }
      />
      <p className="sr-only">{text}</p>
      {failed && <Problem>The preview could not be drawn. You can still download the PDF.</Problem>}
    </figure>
  );
}
