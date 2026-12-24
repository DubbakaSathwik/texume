"use client";

import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { EditorState, StateEffect, StateField, type Range } from "@codemirror/state";
import { Decoration, EditorView, keymap, lineNumbers, type DecorationSet } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

export type EditorHandle = {
  /** Replaces everything, for example after an AI fix. Ctrl+Z still brings the old text back. */
  replace: (text: string) => void;
  goTo: (line: number) => void;
  markErrors: (lines: number[]) => void;
};

const setErrors = StateEffect.define<number[]>();
const errorLines = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, change) {
    let next = marks.map(change.changes);
    for (const effect of change.effects)
      if (effect.is(setErrors)) {
        const ranges: Range<Decoration>[] = effect.value
          .filter((line) => line >= 1 && line <= change.state.doc.lines)
          .sort((a, b) => a - b)
          .map((line) =>
            Decoration.line({ class: "cm-error-line" }).range(change.state.doc.line(line).from),
          );
        next = Decoration.set(ranges);
      }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const theme = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "transparent", color: "var(--color-ground)" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { fontFamily: "var(--font-code)", lineHeight: "2.1", overflow: "auto" },
    ".cm-content": { padding: "20px 0", caretColor: "var(--color-gold)" },
    ".cm-line": { padding: "0 16px 0 0" },
    ".cm-gutters": {
      backgroundColor: "var(--color-umber)",
      color: "var(--color-code-number)",
      border: "none",
    },
    ".cm-lineNumbers .cm-gutterElement": { minWidth: "48px", padding: "0 18px 0 0" },
    ".cm-cursor": { borderLeftColor: "var(--color-gold)", borderLeftWidth: "2px" },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground":
      { backgroundColor: "#736b60" },
    ".cm-error-line": { backgroundColor: "rgba(213, 160, 33, .28)" },
  },
  { dark: true },
);

const colours = HighlightStyle.define([
  { tag: [tags.tagName, tags.keyword], color: "var(--color-code-command)" },
  { tag: tags.comment, color: "var(--color-code-number)" },
]);

export function CodeEditor({
  ref,
  label = "LaTeX code",
  initial,
  onChange,
  onCompile,
}: {
  ref: Ref<EditorHandle>;
  label?: string;
  initial: string;
  onChange: (text: string) => void;
  onCompile: () => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const start = useRef(initial);
  const name = useRef(label);
  const handlers = useRef({ onChange, onCompile });
  useEffect(() => {
    handlers.current = { onChange, onCompile };
  });

  useEffect(() => {
    const compile = () => {
      handlers.current.onCompile();
      return true;
    };
    const editor = new EditorView({
      parent: holder.current!,
      state: EditorState.create({
        doc: start.current,
        extensions: [
          lineNumbers(),
          history(),
          keymap.of([
            { key: "Mod-Enter", run: compile },
            { key: "Mod-s", run: compile },
            // Escape, then Tab, leaves the editor: CodeMirror's own rule for keyboard users.
            indentWithTab,
            ...defaultKeymap.filter((binding) => binding.key !== "Mod-Enter"),
            ...historyKeymap,
          ]),
          StreamLanguage.define(stex),
          syntaxHighlighting(colours),
          errorLines,
          theme,
          EditorView.contentAttributes.of({
            "aria-label": name.current,
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((t) => t.isUserEvent("texume")))
              handlers.current.onChange(update.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = editor;
    // Open at the resume itself, below the template's setup lines.
    const body = start.current.indexOf("\\begin{document}");
    if (body > 0)
      editor.dispatch({
        effects: EditorView.scrollIntoView(body, { y: "start", yMargin: 20 }),
      });
    return () => {
      start.current = editor.state.doc.toString();
      editor.destroy();
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      replace: (text) =>
        view.current?.dispatch({
          changes: { from: 0, to: view.current.state.doc.length, insert: text },
          effects: setErrors.of([]),
          userEvent: "texume.replace",
        }),
      goTo: (number) => {
        const editor = view.current;
        if (!editor) return;
        const line = editor.state.doc.line(Math.min(Math.max(number, 1), editor.state.doc.lines));
        editor.dispatch({
          selection: { anchor: line.from },
          effects: EditorView.scrollIntoView(line.from, { y: "center" }),
        });
        editor.focus();
      },
      markErrors: (lines) => view.current?.dispatch({ effects: setErrors.of(lines) }),
    }),
    [],
  );

  return <div ref={holder} className="h-full text-[13px] web:text-[14.5px]" />;
}
