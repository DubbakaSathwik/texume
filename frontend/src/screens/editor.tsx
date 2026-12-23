"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { CodeEditor, type EditorHandle } from "@/components/code-editor";
import { Flags } from "@/components/flags";
import { Gate, LoadFailed, Loading } from "@/components/gate";
import { ArrowLeft } from "@/components/icons";
import { PdfView } from "@/components/pdf-view";
import { Button, ButtonLink, iconButton, Problem, textLink, WaitingBar } from "@/components/ui";
import { api, ApiError, type LatexError, type Me, type Pdf, type Resume } from "@/lib/api";
import { readDraft } from "@/lib/drafts";
import { explain, hasCode } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { useAutosave } from "@/lib/use-autosave";
import { useLoad } from "@/lib/use-load";

export const Editor = () => (
  <Suspense fallback={<Loading />}>
    <Gate>{(me) => <Load me={me} />}</Gate>
  </Suspense>
);

function Load({ me }: { me: Me }) {
  const id = useSearchParams().get("id") ?? "";
  const resume = useLoad(() => api.resume(id));
  if (resume.error !== null)
    return hasCode(resume.error, "not_found") ? (
      <main className="mx-auto flex min-h-dvh max-w-460 flex-col items-start justify-center gap-18 px-24">
        <h1 className="text-[30px] font-semibold tracking-[-0.035em]">That resume was not found</h1>
        <p className="text-[16px] text-muted">It may have been deleted.</p>
        <ButtonLink look="gold" href="/templates">
          Go to templates
        </ButtonLink>
      </main>
    ) : (
      <LoadFailed error={resume.error} retry={resume.retry} />
    );
  if (!resume.data) return <Loading label="Opening your resume" />;
  return <Workspace key={resume.data.id} first={resume.data} me={me} />;
}

type Busy = "" | "compiling" | "repairing" | "undoing" | "downloading";

function Workspace({ first, me }: { first: Resume; me: Me }) {
  const { refresh } = useSession();
  const editor = useRef<EditorHandle>(null);
  const draftKey = `resume:${first.id}`;
  // Text from last time that never reached the server
  const [unsaved] = useState(() => readDraft(draftKey, first.tex));
  const latest = useRef(unsaved ? { ...first, revision: unsaved.revision } : first);
  const [resume, setResume] = useState(first);
  const [busy, setBusy] = useState<Busy>("compiling");
  const [pdf, setPdf] = useState<(Pdf & { old: boolean }) | null>(null);
  const [errors, setErrors] = useState<LatexError[] | null>(null);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState<unknown>(null);
  const [tab, setTab] = useState<"code" | "preview">("code");
  const [showFlags, setShowFlags] = useState(true);

  const keep = useCallback((next: Resume) => {
    latest.current = next;
    setResume(next);
  }, []);

  const autosave = useAutosave({
    draft: draftKey,
    revision: () => latest.current.revision,
    save: async (tex) => {
      if (!tex.trim())
        throw new ApiError(422, "empty", "The document is empty. Undo to bring it back.");
      try {
        keep(await api.saveResume(first.id, tex, latest.current.revision));
      } catch (error) {
        if (!hasCode(error, "changed_elsewhere")) throw error;
        // It may be our own earlier save, whose answer got lost.
        const now = await api.resume(first.id);
        if (now.tex !== tex) throw error;
        keep(now);
      }
    },
  });
  const { flush, change } = autosave;

  const showErrors = useCallback((found: LatexError[]) => {
    setErrors(found);
    editor.current?.markErrors(found.flatMap((e) => (e.line === null ? [] : [e.line])));
  }, []);

  /** Saves, then makes the PDF. Returns it when that worked. */
  const compile = useCallback(async (): Promise<Pdf | null> => {
    setFailure(null);
    if (!(await flush())) return null;
    try {
      const made = await api.compile(first.id);
      setPdf({ ...made, old: false });
      showErrors([]);
      setErrors(null);
      keep({ ...latest.current, compile_status: "ok", has_working_version: true });
      return made;
    } catch (error) {
      if (hasCode(error, "latex_error", "compile_timeout")) {
        const found = (error as ApiError).details.errors as LatexError[] | undefined;
        showErrors(found?.length ? found : [{ line: null, message: explain(error) }]);
        keep({ ...latest.current, compile_status: "failed" });
      } else setFailure(error);
      return null;
    }
  }, [first.id, flush, keep, showErrors]);

  const run = useCallback(async (kind: Busy, work: () => Promise<unknown>) => {
    setBusy(kind);
    setNotice("");
    setFailure(null);
    try {
      await work();
    } catch (error) {
      setFailure(error);
    }
    setBusy("");
  }, []);

  useEffect(() => {
    let current = true;
    if (unsaved) change(unsaved.text);
    const timer = setTimeout(() => void compile().finally(() => current && setBusy("")));
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [compile, change, unsaved]);

  const recompile = () => {
    if (!busy) void run("compiling", compile);
  };

  const repair = () =>
    run("repairing", async () => {
      if (!(await flush())) return;
      const result = await api.repair(first.id, latest.current.revision);
      refresh().catch(() => {});
      keep(result.resume);
      if (!result.fixed) {
        showErrors(result.errors);
        setNotice(
          `AI tried ${result.attempts} times and could not fix it. Your code is unchanged.`,
        );
        return;
      }
      editor.current?.replace(result.resume.tex);
      await compile();
      setNotice("Error fixed. Your words are unchanged.");
    });

  const undo = () =>
    run("undoing", async () => {
      if (!(await flush())) return;
      const back = await api.undo(first.id, latest.current.revision);
      keep(back);
      editor.current?.replace(back.tex);
      await compile();
      setNotice("Swapped with the earlier version.");
    });

  const reload = () =>
    run("compiling", async () => {
      const fresh = await api.resume(first.id);
      autosave.drop();
      keep(fresh);
      editor.current?.replace(fresh.tex);
      await compile();
    });

  const keepMine = () =>
    run("compiling", async () => {
      keep(await api.resume(first.id)); // only its revision matters; our text is still waiting
      await compile();
    });

  const download = () =>
    run("downloading", async () => {
      const upToDate =
        pdf && !pdf.old && autosave.state === "saved" && pdf.revision === latest.current.revision;
      const ready = upToDate ? pdf : await compile();
      if (!ready) return;
      const url = URL.createObjectURL(ready.blob);
      const name = (me.profile?.full_name ?? "").trim().replace(/[^\p{L}\p{N}]+/gu, "-");
      Object.assign(document.createElement("a"), {
        href: url,
        download: `${name ? `${name}-` : ""}resume.pdf`,
      }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Downloaded");
    });

  const lastWorking = () =>
    run("compiling", async () => {
      setPdf({ ...(await api.compile(first.id, "last_working")), old: true });
      setTab("preview");
    });

  const problem = autosave.error ?? failure;
  const stale = hasCode(problem, "changed_elsewhere");
  const status =
    autosave.state === "failed"
      ? "Not saved"
      : busy === "repairing"
        ? "AI is fixing it"
        : busy === "undoing" || busy === "compiling" || busy === "downloading"
          ? "Compiling"
          : autosave.state !== "saved"
            ? "Saving"
            : { ok: "Compiled", failed: "Has an error", never: "Changed, not compiled" }[
                resume.compile_status
              ];
  const downloadText = busy === "downloading" ? "Preparing" : "Download PDF";
  const fillLink = `/ai-fill?id=${first.id}`;

  return (
    <div className="flex h-dvh flex-col web:h-auto web:min-h-dvh wide:h-dvh">
      <header className="flex flex-none flex-wrap items-center gap-4 py-10 pr-24 pl-10 web:gap-12 web:py-14 web:pr-32 web:pl-20">
        <Link href="/templates" aria-label="Back to templates" className={iconButton}>
          <ArrowLeft />
        </Link>
        <h1 className="min-w-0 truncate text-[18px] font-semibold tracking-[-0.015em]">
          {resume.template_name}
        </h1>
        <span
          role="status"
          className="ml-auto text-[14px] font-medium text-muted web:mr-auto web:ml-0"
        >
          {status}
        </span>
        <div className="hidden flex-wrap gap-12 web:flex">
          <Button disabled={busy !== ""} onClick={recompile} title="Ctrl or Command + Enter">
            Compile
          </Button>
          <ButtonLink look="gold" href={fillLink}>
            AI fill
          </ButtonLink>
          <Button
            look="dark"
            disabled={busy !== ""}
            onClick={() => void download()}
            className="min-w-142"
          >
            {downloadText}
          </Button>
        </div>
      </header>

      <div
        role="group"
        aria-label="View"
        className="relative mx-24 mb-14 flex flex-none rounded-[13px] bg-cream p-4 web:hidden"
      >
        <div
          aria-hidden
          className={`absolute top-4 left-4 h-44 w-[calc(50%-4px)] rounded-[10px] bg-paper transition-transform duration-400 ease-soft ${
            tab === "preview" ? "translate-x-full" : ""
          }`}
        />
        {(["code", "preview"] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            onClick={() => setTab(name)}
            className="relative h-44 flex-1 text-[15px] font-semibold capitalize"
          >
            {name}
          </button>
        ))}
      </div>

      {problem !== null && (
        <div className="flex-none px-24 pb-12 web:px-20">
          <Problem
            action={
              stale ? (
                <span className="flex flex-wrap gap-8">
                  <Button disabled={busy !== ""} onClick={() => void keepMine()}>
                    Keep mine
                  </Button>
                  <Button disabled={busy !== ""} onClick={() => void reload()}>
                    Use the other one
                  </Button>
                </span>
              ) : (
                <Button onClick={() => (autosave.error ? void flush() : recompile())}>
                  Try again
                </Button>
              )
            }
          >
            {stale ? "This resume was changed in another tab or device." : explain(problem)}
            {autosave.error !== null && !stale && " Your changes are still here."}
          </Problem>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col wide:flex-row">
        <div
          className={`on-dark min-h-0 min-w-0 flex-1 flex-col bg-umber text-ground web:flex web:h-[70dvh] web:flex-none wide:h-auto wide:flex-1 ${
            tab === "code" ? "flex" : "hidden"
          }`}
        >
          <div className="flex flex-none bg-ink px-6 pt-6">
            <span className="flex min-h-44 items-center rounded-t-[9px] bg-umber px-18 font-code text-[13px]">
              main.tex
            </span>
          </div>
          <div className="min-h-0 flex-1">
            <CodeEditor
              ref={editor}
              initial={unsaved?.text ?? first.tex}
              onChange={(text) => {
                setNotice("");
                autosave.change(text);
              }}
              onCompile={recompile}
            />
          </div>
          {errors && (
            <Errors
              errors={errors}
              busy={busy}
              left={me.ai_actions_left}
              hasWorking={resume.has_working_version}
              onGo={(line) => editor.current?.goTo(line)}
              onRepair={() => void repair()}
              onLastWorking={() => void lastWorking()}
            />
          )}
        </div>

        <div
          role="region"
          aria-label="Preview"
          tabIndex={0} // so the arrow keys can scroll it
          className={`min-h-0 min-w-0 flex-1 flex-col items-center gap-22 overflow-auto bg-cream px-22 py-24 web:flex web:px-32 web:py-36 ${
            tab === "preview" ? "flex" : "hidden"
          }`}
        >
          {showFlags && resume.flags.length > 0 && (
            <div className="w-full max-w-560">
              <Flags flags={resume.flags} title="Check these before you send it" />
              <button type="button" className={textLink} onClick={() => setShowFlags(false)}>
                I have checked them
              </button>
            </div>
          )}
          {pdf?.old && (
            <p className="text-[15px] font-semibold">This is your last working version.</p>
          )}
          <div className="relative w-full max-w-560 flex-none">
            {pdf ? (
              <PdfView blob={pdf.blob} label="Resume preview" />
            ) : (
              <div className="flex aspect-[210/297] w-full items-center justify-center bg-paper p-24 text-center text-[15px] text-muted shadow-sheet">
                {errors
                  ? "Fix the error to see your resume."
                  : busy
                    ? "Making your PDF"
                    : "No preview yet"}
              </div>
            )}
            {busy !== "" && (
              <div aria-hidden className="scan absolute -inset-x-10 top-1/2 h-3 bg-gold" />
            )}
          </div>
          <Button
            look="dark"
            disabled={busy !== ""}
            onClick={() => void download()}
            className="min-w-170 flex-none web:hidden"
          >
            {downloadText}
          </Button>
        </div>
      </div>

      <footer className="flex min-h-40 flex-none flex-wrap items-center justify-between gap-x-24 gap-y-4 px-24 pt-10 text-[14px] text-muted web:px-20 web:pr-32 web:pb-10">
        <span role="status">{notice || "Saved as you type"}</span>
        {resume.can_undo && (
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => void undo()}
            className="min-h-32 font-semibold text-ink underline decoration-mauve underline-offset-4"
          >
            Undo last AI change
          </button>
        )}
        <span className="hidden web:inline">
          {pdf ? `${pdf.pages} ${pdf.pages === 1 ? "page" : "pages"}, A4` : "A4"}
        </span>
      </footer>
      <div className="flex flex-none gap-10 px-24 pt-10 pb-20 web:hidden">
        <ButtonLink look="gold" href={fillLink} className="min-h-52 flex-[1.3] px-8">
          AI fill
        </ButtonLink>
        <Button className="min-h-52 flex-1 px-6" disabled={busy !== ""} onClick={recompile}>
          Compile
        </Button>
      </div>
    </div>
  );
}

function Errors({
  errors,
  busy,
  left,
  hasWorking,
  onGo,
  onRepair,
  onLastWorking,
}: {
  errors: LatexError[];
  busy: Busy;
  left: number;
  hasWorking: boolean;
  onGo: (line: number) => void;
  onRepair: () => void;
  onLastWorking: () => void;
}) {
  return (
    <section
      aria-label="Compile errors"
      className="up max-h-[45%] flex-none overflow-y-auto bg-ink px-18 py-14 text-[15px]"
    >
      <h2 role="alert" className="font-semibold">
        {errors.length === 1 ? "One error stops the PDF" : `${errors.length} errors stop the PDF`}
      </h2>
      <ul>
        {errors.slice(0, 5).map((error, i) => (
          <li key={i} className="flex min-h-44 items-center gap-12">
            {error.line !== null && (
              <button
                type="button"
                className="min-h-44 flex-none font-semibold text-code-command underline underline-offset-4"
                onClick={() => onGo(error.line!)}
              >
                Line {error.line}
              </button>
            )}
            <span className="min-w-0 wrap-anywhere">{error.message}</span>
          </li>
        ))}
      </ul>
      {busy === "repairing" ? (
        <div className="flex flex-col gap-8 pt-6">
          Trying up to 3 times. This can take a minute.
          <WaitingBar onDark />
        </div>
      ) : (
        <div className="flex flex-wrap gap-10 pt-6">
          <Button look="gold" disabled={busy !== "" || left < 1} onClick={onRepair}>
            {left < 1 ? "No AI actions left today" : "Fix with AI"}
          </Button>
          {hasWorking && (
            <Button disabled={busy !== ""} onClick={onLastWorking}>
              Show last working PDF
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
