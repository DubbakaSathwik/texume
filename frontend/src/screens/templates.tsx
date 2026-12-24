"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type DragEvent } from "react";
import { AccountMenu } from "@/components/account-menu";
import { Dialog } from "@/components/dialog";
import { Gate } from "@/components/gate";
import { FileIcon } from "@/components/icons";
import { PdfView } from "@/components/pdf-view";
import { MiniPage, Thumb, thumbLook } from "@/components/thumb";
import {
  Button,
  ButtonLink,
  FileButton,
  Problem,
  textLink,
  WaitingBar,
  Wordmark,
} from "@/components/ui";
import { api, type Me, type ResumeSummary, type Section, type Template } from "@/lib/api";
import { ago } from "@/lib/ago";
import { explain, hasCode } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { useLoad } from "@/lib/use-load";

export const Templates = () => <Gate>{(me) => <TemplatesView me={me} />}</Gate>;

const ACCEPT = ".png,.jpg,.jpeg,.pdf";
const MAX_FILE = 8_000_000;

export function fileProblem(file: { name: string; size: number }): string {
  if (!/\.(png|jpe?g|pdf)$/i.test(file.name)) return "Use a PNG, JPG or PDF file.";
  if (file.size > MAX_FILE) return "That file is over 8 MB. Try a smaller one.";
  return file.size === 0 ? "That file is empty." : "";
}

type Import =
  | { step: "idle" }
  | { step: "reading" }
  | { step: "failed"; message: string; closest?: string }
  | { step: "done"; template: Template; original: File; preview: Blob };

export function TemplatesView({ me }: { me: Me }) {
  const router = useRouter();
  const { refresh } = useSession();
  const templates = useLoad(() => api.templates());
  const resumes = useLoad(() => api.resumes());
  const sections = useLoad(() => api.sections());
  const [opening, setOpening] = useState("");
  const [failure, setFailure] = useState("");
  const [adding, setAdding] = useState<Import>({ step: "idle" });
  const [listing, setListing] = useState(false);
  const [removing, setRemoving] = useState<Template | null>(null);

  const open = async (templateId: string) => {
    setOpening(templateId);
    setFailure("");
    try {
      const resume = await api.createResume(templateId);
      router.push(`/editor?id=${resume.id}`);
    } catch (error) {
      setFailure(explain(error));
      if (hasCode(error, "too_many_resumes")) setListing(true);
      setOpening("");
    }
  };

  const add = async (file: File) => {
    const problem = fileProblem(file);
    if (problem) return setAdding({ step: "failed", message: problem });
    setAdding({ step: "reading" });
    try {
      const name = file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Your template";
      const template = await api.importTemplate(file, name);
      templates.set([...(templates.data ?? []), template]);
      const preview = await api.previewTemplate(template.id);
      setAdding({ step: "done", template, original: file, preview });
    } catch (error) {
      const closest = hasCode(error, "import_failed")
        ? String((error as { details?: Record<string, unknown> }).details?.closest_template ?? "")
        : "";
      setAdding({ step: "failed", message: explain(error), closest });
    }
    refresh().catch(() => {});
  };

  const remove = async (template: Template) => {
    try {
      await api.deleteTemplate(template.id);
      templates.set((templates.data ?? []).filter((t) => t.id !== template.id));
      return true;
    } catch (error) {
      setFailure(explain(error));
      return false;
    }
  };

  const last = resumes.data?.[0];
  const files = sections.data?.filter((s) => s.active?.text.trim()) ?? [];
  const closest = templates.data?.find((t) => adding.step === "failed" && t.id === adding.closest);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-12 pt-14 pr-20 pb-6 pl-24 web:px-56 web:py-20">
        <Wordmark />
        <div className="flex items-center gap-12">
          <AccountMenu me={me} />
          <ButtonLink href="/my-details" className="max-web:hidden">
            My details
          </ButtonLink>
        </div>
      </header>

      <main className="flex flex-col gap-20 px-24 pt-14 pb-120 web:gap-44 web:px-56 web:pt-16 web:pb-72">
        {last ? (
          <LastResume
            last={last}
            count={resumes.data!.length}
            files={files}
            showAll={() => setListing(true)}
          />
        ) : (
          resumes.data && sections.data && files.length === 0 && <FirstStep />
        )}

        <div className="flex flex-col gap-10">
          <h1 className="text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] web:text-[46px]">
            Pick a template
          </h1>
          <p className="hidden text-[18px] leading-[1.5] text-muted web:block">
            The ready-made ones use one column, which ATS software reads best.
          </p>
        </div>

        {failure && <Problem>{failure}</Problem>}
        {templates.error !== null && (
          <Problem action={<Button onClick={templates.retry}>Try again</Button>}>
            {explain(templates.error)}
          </Problem>
        )}

        <ul className="grid grid-cols-2 gap-x-16 gap-y-24 web:grid-cols-3 web:gap-x-32 web:gap-y-36 wide:grid-cols-4">
          {templates.data?.map((template, i) => (
            <li key={template.id} className="flex flex-col">
              <button
                type="button"
                disabled={opening !== ""}
                onClick={() => void open(template.id)}
                className="tile up flex flex-col gap-12 text-left"
                style={{ animationDelay: `${0.05 + i * 0.06}s` }}
              >
                <span
                  aria-hidden
                  className={`tile-card relative flex aspect-[1/1.2] w-full flex-col gap-6 overflow-hidden bg-paper px-14 py-16 shadow-[0_10px_24px_-18px_rgba(75,66,55,.6),0_0_0_1px_var(--color-sheet-edge)] web:aspect-[1/1.12]`}
                >
                  <Thumb look={thumbLook(template.id)} />
                  {opening === template.id && <ScanLine />}
                </span>
                <span className="flex w-full justify-between gap-8 text-[15px] font-semibold">
                  <span className="min-w-0 wrap-anywhere">
                    {opening === template.id ? "Opening" : template.name}
                  </span>
                  <span aria-hidden className="tile-edit hidden web:block">
                    Edit
                  </span>
                </span>
                <span className="-mt-8 text-[14px] leading-[1.4] text-muted">
                  {template.built_in ? template.description : "Added by you"}
                </span>
              </button>
              {!template.built_in && (
                <button
                  type="button"
                  className={`${textLink} self-start`}
                  aria-label={`Remove ${template.name}`}
                  onClick={() => setRemoving(template)}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
          {templates.data ? (
            <li className="up flex flex-col gap-12" style={{ animationDelay: ".3s" }}>
              <AddTile state={adding.step} onFile={(file) => void add(file)} />
            </li>
          ) : (
            templates.error === null && <EmptyTiles />
          )}
        </ul>

        {adding.step === "failed" && (
          <Problem
            action={
              closest ? (
                <Button onClick={() => void open(closest.id)}>Use {closest.name}</Button>
              ) : (
                <Button onClick={() => setAdding({ step: "idle" })}>Dismiss</Button>
              )
            }
          >
            {adding.message}
            {closest && ` ${closest.name} looks closest to your picture.`}
          </Problem>
        )}
      </main>

      <nav
        aria-label="Quick actions"
        className="fixed inset-x-0 bottom-0 z-10 flex gap-12 border-t border-hairline bg-ground px-24 pt-14 pb-20 web:hidden"
      >
        <ButtonLink href="/my-details" className="min-h-52 flex-1">
          My details
        </ButtonLink>
        <FileButton
          accept={ACCEPT}
          disabled={adding.step === "reading"}
          onFile={(file) => void add(file)}
          className="flex min-h-52 flex-1 items-center justify-center rounded-[11px] bg-gold text-[16px] font-semibold"
        >
          {adding.step === "reading" ? "Reading" : "Add template"}
        </FileButton>
      </nav>

      {adding.step === "done" && (
        <Compare
          result={adding}
          onClose={() => setAdding({ step: "idle" })}
          onUse={() => void open(adding.template.id)}
          onRetry={async (file) => {
            const old = adding.template;
            setAdding({ step: "idle" });
            if (await remove(old)) await add(file);
          }}
        />
      )}
      {listing && resumes.data && (
        <AllResumes
          resumes={resumes.data}
          onChange={resumes.set}
          onClose={() => setListing(false)}
        />
      )}
      {removing && (
        <Dialog title={`Remove ${removing.name}?`} onClose={() => setRemoving(null)}>
          <p className="text-[16px] leading-[1.5] text-muted">
            Resumes you already made from it keep working.
          </p>
          <div className="flex gap-12">
            <Button
              look="danger"
              className="flex-1"
              onClick={() => {
                void remove(removing);
                setRemoving(null);
              }}
            >
              Remove
            </Button>
            <Button className="flex-1" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const ScanLine = () => <span className="scan absolute -inset-x-6 top-1/2 block h-3 bg-gold" />;

const EmptyTiles = () =>
  [0, 1, 2].map((i) => (
    <li key={i} aria-hidden className="aspect-[1/1.2] bg-cream opacity-60 web:aspect-[1/1.12]" />
  ));

const card =
  "up flex flex-none flex-wrap items-center gap-16 rounded-[18px] bg-cream p-18 web:gap-x-48 web:gap-y-28 web:rounded-[22px] web:px-32 web:py-28";

function LastResume({
  last,
  count,
  files,
  showAll,
}: {
  last: ResumeSummary;
  count: number;
  files: Section[];
  showAll: () => void;
}) {
  return (
    <section aria-label="Your work" className={card}>
      <div className="flex flex-[1_1_260px] items-center gap-20 wide:flex-[1_1_380px]">
        <MiniPage />
        <div className="flex flex-col items-start gap-6">
          <h2 className="text-[19px] font-semibold tracking-[-0.02em] web:text-[23px]">
            Pick up where you left off
          </h2>
          <p className="text-[15px] leading-[1.5] text-muted">
            {last.template_name}, edited {ago(last.updated_at)}
          </p>
          <div className="flex flex-wrap gap-x-20">
            <Link className={textLink} href={`/editor?id=${last.id}`}>
              Open in editor
            </Link>
            <button type="button" className={textLink} onClick={showAll}>
              {count === 1 ? "Manage" : `All ${count} resumes`}
            </button>
            <Link className={textLink} href="/history">
              History
            </Link>
          </div>
        </div>
      </div>
      {files.length > 0 && (
        <div className="hidden flex-[1_1_400px] flex-col gap-12 web:flex">
          <h3 className="text-[15px] font-semibold">Your section files</h3>
          <div className="flex flex-wrap gap-8">
            {files.map((section) => (
              <Link
                key={section.kind}
                href={`/my-details?open=${section.kind}`}
                className="btn inline-flex min-h-44 items-center gap-8 rounded-[9px] bg-paper px-13 font-code text-[13.5px] text-ink no-underline"
              >
                <FileIcon size={17} className="text-taupe" />
                {section.file_name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

const FirstStep = () => (
  <section aria-label="Start here" className={card}>
    <MiniPage />
    <div className="flex flex-[1_1_180px] flex-col gap-6">
      <h2 className="text-[19px] font-semibold tracking-[-0.02em] web:text-[23px]">
        Start with your history
      </h2>
      <p className="text-[15px] leading-[1.5] text-muted">
        Paste it once in My details. Every template is then filled from it.
      </p>
    </div>
    <ButtonLink look="gold" href="/my-details" className="w-full web:w-auto">
      Add my details
    </ButtonLink>
  </section>
);

function AddTile({ state, onFile }: { state: Import["step"]; onFile: (file: File) => void }) {
  const [over, setOver] = useState(false);
  if (state === "reading")
    return (
      <>
        <div
          aria-hidden
          className="relative flex aspect-[1/1.2] flex-col gap-6 bg-paper px-14 py-16 opacity-80 shadow-[0_0_0_1px_var(--color-sheet-edge)] web:aspect-[1/1.12]"
        >
          <Thumb look="dated" repeat={false} />
          <ScanLine />
        </div>
        <div role="status" className="text-[15px] font-semibold">
          Reading the layout
          <span className="block pt-4 text-[14px] font-normal text-muted">
            This can take a minute or two.
          </span>
        </div>
      </>
    );

  const drag = (inside: boolean) => (event: DragEvent) => {
    event.preventDefault();
    setOver(inside);
  };
  return (
    <div
      onDragOver={drag(true)}
      onDragLeave={drag(false)}
      onDrop={(event) => {
        drag(false)(event);
        const file = event.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <FileButton
        accept={ACCEPT}
        onFile={onFile}
        className={`flex aspect-[1/1.2] w-full flex-col items-center justify-center gap-12 border-2 border-dashed p-14 text-center text-[15px] leading-[1.4] font-semibold web:aspect-[1/1.12] ${
          over ? "border-gold bg-cream" : "border-mauve"
        }`}
      >
        <svg
          aria-hidden
          width="34"
          height="34"
          viewBox="0 0 34 34"
          strokeWidth="3"
          strokeLinecap="round"
          className="stroke-gold"
        >
          <path d="M17 6v22M6 17h22" />
        </svg>
        Drop an image or PDF
      </FileButton>
      <div className="pt-12 text-[15px] font-semibold">Add your own</div>
      <div className="pt-4 text-[14px] leading-[1.4] text-muted">AI rebuilds it as LaTeX</div>
    </div>
  );
}

function Compare({
  result,
  onClose,
  onUse,
  onRetry,
}: {
  result: Extract<Import, { step: "done" }>;
  onClose: () => void;
  onUse: () => void;
  onRetry: (file: File) => Promise<void>;
}) {
  const [picture] = useState(() =>
    result.original.name.toLowerCase().endsWith(".pdf") ? "" : URL.createObjectURL(result.original),
  );
  const heading = "pb-10 text-[15px] font-semibold";
  return (
    <Dialog wide title="Does it match?" onClose={onClose}>
      <p className="text-[16px] leading-[1.5] text-muted">
        AI rebuilt the layout with sample details. You can adjust the LaTeX in the editor.
      </p>
      <div className="grid grid-cols-2 gap-14 rounded-[10px] bg-cream p-14 web:gap-24 web:p-24">
        <div>
          <h3 className={heading}>Your file</h3>
          {picture ? (
            // A local file, so there is nothing for next/image to optimise.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture} alt="The file you added" className="w-full shadow-sheet" />
          ) : (
            <PdfView blob={result.original} label="The file you added" />
          )}
        </div>
        <div>
          <h3 className={heading}>Rebuilt</h3>
          <PdfView blob={result.preview} label="The rebuilt template" />
        </div>
      </div>
      <div className="flex flex-wrap gap-12">
        <Button look="gold" className="min-h-54 flex-[1_1_160px]" onClick={onUse}>
          Use it now
        </Button>
        <Button className="min-h-54 flex-[1_1_120px]" onClick={onClose}>
          Keep for later
        </Button>
        <FileButton
          accept={ACCEPT}
          onFile={(file) => void onRetry(file)}
          className="flex min-h-54 flex-[1_1_160px] items-center justify-center rounded-[11px] border-[1.5px] border-dashed border-mauve px-16 text-[15px] font-semibold"
        >
          Replace with another file
        </FileButton>
      </div>
    </Dialog>
  );
}

function AllResumes({
  resumes,
  onChange,
  onClose,
}: {
  resumes: ResumeSummary[];
  onChange: (resumes: ResumeSummary[]) => void;
  onClose: () => void;
}) {
  const [asking, setAsking] = useState("");
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");

  const remove = async (id: string) => {
    setBusy(id);
    setFailure("");
    try {
      await api.deleteResume(id);
      const rest = resumes.filter((r) => r.id !== id);
      onChange(rest);
      if (!rest.length) onClose();
    } catch (error) {
      setFailure(explain(error));
    }
    setBusy("");
  };

  return (
    <Dialog title="Your resumes" onClose={onClose}>
      {failure && <Problem>{failure}</Problem>}
      <ul>
        {resumes.map((resume) => (
          <li
            key={resume.id}
            className="flex min-h-64 flex-wrap items-center gap-x-16 border-b border-hairline"
          >
            <div className="flex-1 text-[16px] leading-[1.35] font-semibold">
              {resume.template_name}
              <span className="block text-[14px] font-normal text-muted">
                Edited {ago(resume.updated_at)}
              </span>
            </div>
            {busy === resume.id ? (
              <div role="status" className="w-80 text-[14px]">
                Deleting
                <WaitingBar />
              </div>
            ) : asking === resume.id ? (
              <>
                <button
                  type="button"
                  className={`${textLink} text-danger`}
                  onClick={() => void remove(resume.id)}
                >
                  Delete for good
                </button>
                <button type="button" className={textLink} onClick={() => setAsking("")}>
                  Keep
                </button>
              </>
            ) : (
              <>
                <Link className={textLink} href={`/editor?id=${resume.id}`}>
                  Open
                </Link>
                <button type="button" className={textLink} onClick={() => setAsking(resume.id)}>
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
