"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { AutoSaveSwitch } from "@/components/auto-save";
import { Flags } from "@/components/flags";
import { Gate, Loading } from "@/components/gate";
import { ChevronDown, Close } from "@/components/icons";
import { Button, iconButton, Problem, Segmented, Tag, textLink, WaitingBar } from "@/components/ui";
import { ago } from "@/lib/ago";
import { api, type Kind, type Me, type Section } from "@/lib/api";
import { readDraft } from "@/lib/drafts";
import { explain, hasCode } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { useAutoSaveOn } from "@/lib/auto-save";
import { useAutosave } from "@/lib/use-autosave";
import { fetchKept, useKept } from "@/lib/use-kept";
import { useLoad } from "@/lib/use-load";
import { TemplatesView } from "./templates";

export const MyDetails = () => (
  <Suspense fallback={<Loading />}>
    <Gate>{(me) => <Drawer me={me} />}</Gate>
  </Suspense>
);

function Drawer({ me }: { me: Me }) {
  const router = useRouter();
  const wanted = useSearchParams().get("open") as Kind | null;
  const sections = useLoad(() => api.sections());
  const [picked, setPicked] = useState<Kind | "" | null>(wanted);
  const heading = useRef<HTMLHeadingElement>(null);

  const all = sections.data ?? [];
  const waiting = all.filter((s) => s.pending);
  const unsaved = all.find((s) => readDraft(`section:${s.kind}`, s.active?.text ?? ""));
  const open = picked ?? (unsaved ?? waiting[0])?.kind ?? "education";

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === "Escape" && router.push("/templates");
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [router]);

  const replace = (changed: Section) =>
    sections.set((now) => now?.map((s) => (s.kind === changed.kind ? changed : s)) ?? null);

  return (
    <div className="h-dvh overflow-hidden">
      <div aria-hidden inert className="hidden h-full overflow-hidden opacity-35 web:block">
        <TemplatesView me={me} />
      </div>
      <main className="drawer fixed inset-y-0 right-0 flex w-full flex-col bg-ground web:w-600 web:shadow-drawer">
        <div className="flex flex-none items-start justify-between pt-16 pr-14 pb-6 pl-24 web:pt-26 web:pr-26 web:pb-10 web:pl-36">
          <div>
            <h1
              ref={heading}
              tabIndex={-1}
              className="pb-4 text-[28px] font-semibold tracking-[-0.03em] outline-none web:text-[32px]"
            >
              My details
            </h1>
            <p className="text-[15px] leading-[1.5] text-muted">
              Each section is saved as its own file.
            </p>
          </div>
          <span className="flex items-center gap-8">
            <AutoSaveSwitch />
            <Link href="/templates" aria-label="Close my details" className={iconButton}>
              <Close />
            </Link>
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-24 pb-12 web:px-36">
          {sections.error !== null && (
            <Problem action={<Button onClick={sections.retry}>Try again</Button>}>
              {explain(sections.error)}
            </Problem>
          )}
          {!sections.data && sections.error === null && (
            <div role="status" className="flex flex-col gap-12 py-18 text-[16px] font-semibold">
              Loading your sections
              <WaitingBar />
            </div>
          )}
          {all.map((section) => (
            <Row
              key={section.kind}
              section={section}
              open={open === section.kind}
              onToggle={() => setPicked(open === section.kind ? "" : section.kind)}
              onChange={replace}
            />
          ))}
        </div>

        <PastePanel
          left={me.ai_actions_left}
          waiting={waiting.length}
          onSorted={(updated) => {
            sections.set(
              (now) => now?.map((s) => updated.find((u) => u.kind === s.kind) ?? s) ?? null,
            );
            setPicked(updated[0]?.kind ?? "");
          }}
        />
      </main>
    </div>
  );
}

function Row({
  section,
  open,
  onToggle,
  onChange,
}: {
  section: Section;
  open: boolean;
  onToggle: () => void;
  onChange: (section: Section) => void;
}) {
  const id = `section-${section.kind}`;
  return (
    <section className="border-b border-hairline">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex min-h-52 w-full items-center gap-12 text-left text-[17px] font-semibold web:min-h-56"
        >
          <span className="flex-1">{section.title}</span>
          {section.pending ? (
            <Tag>Updated</Tag>
          ) : (
            !section.active?.text.trim() && (
              <span className="text-[14px] font-medium text-muted">Empty</span>
            )
          )}
          <ChevronDown
            size={18}
            className={`text-taupe transition-transform duration-350 ${open ? "rotate-180" : ""}`}
          />
        </button>
      </h2>
      {open && (
        <div id={id} className="up flex flex-col gap-12 pb-18">
          <Details section={section} onChange={onChange} />
        </div>
      )}
    </section>
  );
}

const PLACEHOLDER: Record<Kind, string> = {
  objective: "The role you want and what you bring, in one or two sentences",
  projects: "### Weather Desk | Live demo | 2026\n- What it does",
  experience: "### Web intern | Campus Lab | Summer 2026\n- What you did",
  education: "### B.E. Computer Science | Your college | 2024 to 2028",
  tech_stack: "- Python\n- React",
  achievements: "- First prize, City Hack, 2025",
  certificates: "- Python basics, Campus Lab",
  activities: "- Coding club lead, 2025",
  languages: "- English\n- Telugu",
  interests: "- Open source",
  hobbies: "- Sketching",
};

const SAVE_TEXT = {
  saved: "Saved",
  waiting: "Saving soon",
  saving: "Saving",
  failed: "Not saved",
};

function Details({
  section,
  onChange,
}: {
  section: Section;
  onChange: (section: Section) => void;
}) {
  const autoSave = useAutoSaveOn();
  const { kind, pending, active } = section;
  const [view, setView] = useState<"text" | "file">("text");
  const [which, setWhich] = useState<"old" | "new">("new");
  const showing = pending && (which === "new" || !active) ? "new" : "old";

  const draftKey = `section:${kind}`;
  // Text from last time that never reached the server
  const [unsaved] = useState(() => readDraft(draftKey, active?.text ?? ""));
  const [text, setText] = useState(unsaved?.text ?? active?.text ?? "");
  const [draft, setDraft] = useState<string | null>(null); // edits to the updated version
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);

  // What our text is based on. For text from last time, only the revision is known.
  const latest = useRef(
    unsaved ? { ...section, active: null, revision: unsaved.revision } : section,
  );
  const keep = (saved: Section) => {
    latest.current = saved;
    onChange(saved);
  };
  const fetchNow = async () => (await api.sections()).find((s) => s.kind === kind)!;
  const autosave = useAutosave({
    draft: draftKey,
    revision: () => latest.current.revision,
    save: async (value) => {
      try {
        keep(await api.saveSection(kind, value, latest.current.revision));
      } catch (error) {
        if (!hasCode(error, "changed_elsewhere")) throw error;
        // It may be our own earlier save, whose answer got lost.
        const now = await fetchNow();
        if (now.active?.text === value) keep(now);
        // Or only the updated version changed, for example because sorting just finished.
        else if (now.active?.text === latest.current.active?.text)
          keep(await api.saveSection(kind, value, now.revision));
        else throw error;
      }
    },
  });
  const { change, pending: unsent } = autosave;
  useEffect(() => {
    if (unsaved) change(unsaved.text);
  }, [change, unsaved]);

  // The list can change around us: sorting adds an updated version to this section.
  const { revision } = section;
  useEffect(() => {
    if (revision > latest.current.revision && !unsent()) latest.current = section;
  }, [revision, section, unsent]);

  const act = async (work: (revision: number) => Promise<Section>) => {
    setBusy(true);
    setFailure(null);
    try {
      if (!(await autosave.flush())) return;
      const saved = await work(latest.current.revision);
      keep(saved);
      setText(saved.active?.text ?? "");
      setDraft(null);
    } catch (error) {
      setFailure(error);
    } finally {
      setBusy(false);
    }
  };

  const reload = async () => {
    try {
      const fresh = await fetchNow();
      autosave.drop();
      keep(fresh);
      setText(fresh.active?.text ?? "");
      setDraft(null);
      setFailure(null);
    } catch (error) {
      setFailure(error);
    }
  };

  const keepMine = async () => {
    try {
      keep(await fetchNow()); // only its revision matters; our text is still waiting
      await autosave.flush();
    } catch (error) {
      setFailure(error);
    }
  };

  const value = showing === "new" ? (draft ?? pending!.text) : text;
  const problem = failure ?? autosave.error;
  const stale = hasCode(problem, "changed_elsewhere");
  const typed = autosave.error !== null; // our text is waiting, so there are two to choose from

  return (
    <>
      <div className="flex flex-wrap justify-between gap-8">
        <Segmented
          label="How to show it"
          value={view}
          onChange={setView}
          options={[
            { value: "text", label: "Text" },
            { value: "file", label: section.file_name, code: true },
          ]}
        />
        {pending && active && (
          <Segmented
            label="Version"
            value={showing}
            onChange={setWhich}
            options={[
              { value: "old", label: "Old" },
              { value: "new", label: "Updated" },
            ]}
          />
        )}
      </div>

      {view === "text" ? (
        <textarea
          aria-label={showing === "new" ? `${section.title}, updated version` : section.title}
          value={value}
          maxLength={20000}
          placeholder={PLACEHOLDER[kind]}
          disabled={busy}
          onChange={(event) => {
            if (showing === "new") return setDraft(event.target.value);
            setText(event.target.value);
            autosave.change(event.target.value);
          }}
          className="field field-sizing-content max-h-320 min-h-92 w-full resize-none rounded-[10px] border-[1.5px] border-hairline bg-paper px-14 py-12 text-[16px] leading-[1.5] placeholder:text-taupe web:min-h-84 web:text-[15px]"
        />
      ) : (
        <SectionFile section={section} text={value} />
      )}

      {pending && showing === "new" && (
        <>
          <Flags flags={pending.flags} />
          <div className="flex gap-10">
            <Button
              look="gold"
              disabled={busy}
              className="flex-[1.2] px-10"
              onClick={() =>
                void act((revision) => api.approve(kind, revision, draft ?? undefined))
              }
            >
              Use this version
            </Button>
            <Button
              disabled={busy}
              className="flex-1 px-10"
              onClick={() => void act((revision) => api.discard(kind, revision))}
            >
              {active ? "Keep old" : "Discard"}
            </Button>
          </div>
        </>
      )}

      {problem !== null ? (
        <Problem
          action={
            <span className="flex flex-wrap gap-8">
              {stale && typed && <Button onClick={() => void keepMine()}>Keep mine</Button>}
              <Button
                onClick={() =>
                  stale ? void reload() : failure ? setFailure(null) : void autosave.flush()
                }
              >
                {stale
                  ? typed
                    ? "Use the other one"
                    : "Reload"
                  : failure
                    ? "Dismiss"
                    : "Try again"}
              </Button>
            </span>
          }
        >
          {stale ? "This section was changed in another tab or device." : explain(problem)}
          {failure === null && !stale && " Your text is still here."}
        </Problem>
      ) : (
        showing === "old" && (
          <div className="flex min-h-22 justify-between gap-12 text-[14px] text-muted">
            <span>
              {ENTRY_HINT.has(kind) ? "Title | Detail | Date, then points" : "One per line"}
            </span>
            <span role="status">
              {!autoSave && autosave.state === "waiting"
                ? "Not saved online yet"
                : active || autosave.state !== "saved"
                  ? SAVE_TEXT[autosave.state]
                  : ""}
            </span>
            {!autoSave && autosave.state === "waiting" && (
              <button
                type="button"
                className="font-semibold text-ink underline underline-offset-4"
                onClick={() => void autosave.flush()}
              >
                Save now
              </button>
            )}
          </div>
        )
      )}

      {section.history.length > 0 && (
        <details className="text-[15px]">
          <summary className={`${textLink} list-none`}>
            Earlier versions ({section.history.length})
          </summary>
          <ul>
            {section.history.toReversed().map((version) => (
              <li
                key={version.version}
                className="flex items-center gap-16 border-t border-hairline py-6"
              >
                <span className="min-w-0 flex-1 text-[14px]">
                  <span className="block truncate">
                    {version.text.replaceAll("\n", " ") || "Empty"}
                  </span>
                  <span className="text-muted">Saved {ago(version.saved_at)}</span>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  className={textLink}
                  aria-label={`Use the version saved ${ago(version.saved_at)}`}
                  onClick={() =>
                    void act((revision) => api.restore(kind, revision, version.version))
                  }
                >
                  Use again
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

const ENTRY_HINT = new Set<Kind>(["projects", "experience", "education"]);

function SectionFile({ section, text }: { section: Section; text: string }) {
  const body = `# ${section.title}\n\n${text.trim()}\n`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([body], { type: "text/markdown" }));
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: section.file_name,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="up flex flex-col gap-12 rounded-[10px] bg-cream p-14">
      <div className="font-code text-[13px] leading-[1.65] wrap-anywhere whitespace-pre-wrap">
        {body.trimEnd()}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-8">
        <span className="text-[14px] text-muted">Kept up to date as you edit</span>
        <button type="button" className={textLink} onClick={download}>
          Download .md
        </button>
      </div>
    </div>
  );
}

const COUNT = [
  "No",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
];

function PastePanel({
  left,
  waiting,
  onSorted,
}: {
  left: number;
  waiting: number;
  onSorted: (updated: Section[]) => void;
}) {
  const { refresh } = useSession();
  const [step, setStep] = useState<"paste" | "sorting" | "done">("paste");
  const { text, set, show, clear } = useKept("paste", "");
  const touched = useRef(text !== "");
  useEffect(() => {
    void fetchKept("paste").then((kept) => {
      if (kept && !touched.current) show(kept); // pasted on another day or device
    });
  }, [show]);
  const [count, setCount] = useState(0);
  const [lost, setLost] = useState<string[]>([]);
  const [failure, setFailure] = useState("");

  const sort = async () => {
    setStep("sorting");
    setFailure("");
    try {
      const result = await api.sort(text);
      setCount(result.updated.length);
      setLost(result.not_placed);
      void clear();
      setStep("done");
      onSorted(result.updated);
    } catch (error) {
      setFailure(explain(error));
      setStep("paste"); // the pasted text is still there
    }
    refresh().catch(() => {});
  };

  return (
    <div className="on-dark flex max-h-[55dvh] min-h-170 flex-none flex-col justify-center gap-12 overflow-y-auto bg-umber px-24 pt-18 pb-22 text-ground web:px-36 web:pb-26">
      {step === "paste" && (
        <>
          <label className="flex flex-col gap-10 text-[16px] font-semibold">
            Paste your whole history
            <textarea
              value={text}
              maxLength={40000}
              onChange={(event) => {
                touched.current = true;
                set(event.target.value);
              }}
              placeholder="Projects, jobs, studies, skills. Any order, any style."
              className="h-72 w-full resize-none rounded-[10px] bg-muted px-14 py-11 text-[16px] leading-[1.5] font-normal text-ground placeholder:text-cream web:text-[15px]"
            />
          </label>
          {failure && <Problem onDark>{failure}</Problem>}
          <div className="flex items-center gap-14">
            <span className="flex-1 text-[14px] leading-[1.4] text-cream">
              {left > 0
                ? `Sent to Groq's or NVIDIA's AI. ${left} ${left === 1 ? "action" : "actions"} left today`
                : "No AI actions left today. You can still edit by hand."}
            </span>
            <Button
              look="gold"
              className="flex-[1.2] px-10"
              disabled={!text.trim() || left < 1}
              onClick={() => void sort()}
            >
              AI add to sections
            </Button>
          </div>
        </>
      )}
      {step === "sorting" && (
        <>
          <div role="status" className="up text-[18px] font-semibold">
            Sorting into sections
          </div>
          <WaitingBar onDark />
        </>
      )}
      {step === "done" && (
        <>
          <div role="status" className="up text-[18px] leading-[1.4] font-semibold">
            {COUNT[count] ?? count} {count === 1 ? "section" : "sections"} updated.
            <span className="block text-[15px] font-normal">
              {waiting > 0
                ? "Check each one, then press Use this version."
                : "All checked. You can pick a template now."}
            </span>
          </div>
          {lost.length > 0 && (
            <div className="rounded-[10px] bg-muted px-14 py-11 text-[15px] leading-[1.45]">
              <b className="font-semibold">Not placed in any section:</b>
              <ul className="list-disc pl-18">
                {lost.map((line, i) => (
                  <li key={i} className="wrap-anywhere">
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Button onClick={() => setStep("paste")}>Add more</Button>
        </>
      )}
    </div>
  );
}
