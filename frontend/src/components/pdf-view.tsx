"use client";

import { useEffect, useRef, useState } from "react";
import { Problem } from "./ui";

const loadPdfJs = async () => {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return pdfjs;
};

/** Draws every page of a PDF, with its text available to screen readers. */
export function PdfView({ blob, label }: { blob: Blob; label: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    let close = () => {};
    void (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const task = pdfjs.getDocument({ data: await blob.arrayBuffer() });
        close = () => void task.destroy();
        const file = await task.promise;
        const pages: HTMLCanvasElement[] = [];
        const words: string[] = [];
        for (let n = 1; n <= file.numPages; n++) {
          const page = await file.getPage(n);
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.className = "block w-full bg-white shadow-sheet";
          await page.render({ canvas, viewport }).promise;
          pages.push(canvas);
          const content = await page.getTextContent();
          words.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
        }
        if (!current) return;
        holder.current?.replaceChildren(...pages); // all at once, so nothing flickers
        setText(words.join("\n"));
        setFailed(false);
      } catch {
        if (current) setFailed(true);
      } finally {
        close();
      }
    })();
    return () => {
      current = false;
    };
  }, [blob]);

  return (
    <figure aria-label={label} className="w-full">
      <div ref={holder} aria-hidden className="flex flex-col gap-22" />
      <p className="sr-only">{text}</p>
      {failed && <Problem>The preview could not be drawn. You can still download the PDF.</Problem>}
    </figure>
  );
}
