"use client";

import {
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { joinFiles, MAIN, splitFiles, type Place, type TexFile } from "@/lib/tex-files";
import { CodeEditor, type EditorHandle } from "./code-editor";

export type SourceHandle = EditorHandle & {
  /** The file and line of a line of the whole document. Null while it is one file. */
  locate: (line: number) => Place | null;
};

const CHOICE = "texume-section-files";
const remembered = () => {
  try {
    return localStorage.getItem(CHOICE) === "yes";
  } catch {
    return false;
  }
};

/** The whole document, in one file or in one file for each section. Both print the same paper. */
export function SourceEditor({
  ref,
  initial,
  onChange,
  onCompile,
  children,
}: {
  ref: Ref<SourceHandle>;
  initial: string;
  onChange: (tex: string) => void;
  onCompile: () => void;
  /** Shown at the end of the row of tabs */
  children: ReactNode;
}) {
  const cut = (tex: string, split: boolean): TexFile[] =>
    split ? splitFiles(tex) : [{ name: MAIN, text: tex }];
  const [split, setSplit] = useState(remembered);
  const [files, setFiles] = useState(() => cut(initial, split)); // which files, and their first text
  const now = useRef(files); // their text as it is now
  const [active, setActive] = useState(MAIN);
  const [wrong, setWrong] = useState<string[]>([]);
  const [unused, setUnused] = useState<string[]>([]);
  const editors = useRef(new Map<string, EditorHandle>());

  const show = useCallback((next: TexFile[]) => {
    for (const { name, text } of next)
      if (now.current.find((file) => file.name === name)?.text !== text)
        editors.current.get(name)?.replace(text);
    now.current = next;
    setFiles(next);
    setUnused([]);
    setWrong([]);
    setActive((name) => (next.some((file) => file.name === name) ? name : MAIN));
  }, []);

  const flip = () => {
    const next = !split;
    setSplit(next);
    show(cut(joinFiles(now.current).tex, next));
    try {
      localStorage.setItem(CHOICE, next ? "yes" : "no");
    } catch {} // only a preference
  };

  const edit = (name: string, text: string) => {
    now.current = now.current.map((file) => (file.name === name ? { name, text } : file));
    const { tex, places } = joinFiles(now.current);
    const used = new Set(places.map((place) => place.file));
    setUnused(now.current.map((file) => file.name).filter((file) => !used.has(file)));
    onChange(tex);
  };

  useImperativeHandle(ref, () => {
    const place = (line: number) => joinFiles(now.current).places[line - 1];
    return {
      replace: (text) => show(cut(text, split)),
      locate: (line) => (split ? (place(line) ?? null) : null),
      goTo: (line) => {
        const { file, line: at } = place(line) ?? { file: MAIN, line };
        setActive(file);
        requestAnimationFrame(() => editors.current.get(file)?.goTo(at));
      },
      markErrors: (lines) => {
        const found = lines.flatMap((line) => place(line) ?? []);
        for (const [name, editor] of editors.current)
          editor.markErrors(found.filter((p) => p.file === name).map((p) => p.line));
        setWrong(split ? found.map((p) => p.file) : []); // one file needs no pointer
      },
    };
  }, [show, split]);

  return (
    <>
      <div className="flex flex-none items-end bg-ink px-6 pt-6">
        <div
          role="group"
          aria-label="Files"
          className="flex min-w-0 flex-1 overflow-x-auto"
          tabIndex={-1}
        >
          {files.map(({ name }) => (
            <button
              key={name}
              type="button"
              aria-pressed={active === name}
              onClick={() => setActive(name)}
              className={`flex min-h-44 flex-none items-center rounded-t-[9px] px-14 font-code text-[13px] ${
                active === name ? "bg-umber" : "text-code-number"
              } ${wrong.includes(name) ? "font-semibold text-code-command underline" : ""}`}
            >
              {name}
              {wrong.includes(name) && <span className="sr-only">, has an error</span>}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={flip}
          className="min-h-44 flex-none px-12 text-[14px] font-semibold underline decoration-mauve underline-offset-4"
        >
          {split ? "One file" : "Split sections"}
        </button>
      </div>
      <div className="flex min-h-32 flex-none items-center bg-umber px-20 pt-6 text-[14px]">
        {unused.includes(active) ? (
          <span>
            Not in your resume. Add <code className="font-code">{`\\input{${active}}`}</code> to
            main.tex to bring it back.
          </span>
        ) : (
          children
        )}
      </div>
      {files.map(({ name, text }) => (
        <div key={name} className={`min-h-0 flex-1 ${active === name ? "" : "hidden"}`}>
          <CodeEditor
            ref={(editor) => {
              if (editor) editors.current.set(name, editor);
              return () => void editors.current.delete(name);
            }}
            label={name === MAIN ? "LaTeX code" : `LaTeX code of ${name}`}
            initial={text}
            onChange={(next) => edit(name, next)}
            onCompile={onCompile}
          />
        </div>
      ))}
    </>
  );
}
