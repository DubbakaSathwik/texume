"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Flags } from "@/components/flags";
import { Gate, LoadFailed, Loading } from "@/components/gate";
import { ArrowLeft } from "@/components/icons";
import { Button, ButtonLink, iconButton, Problem, Tag, WaitingBar } from "@/components/ui";
import {
  api,
  type Kind,
  type Me,
  type Profile,
  type Question,
  type Resume,
  type Section,
} from "@/lib/api";
import { explain } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { sheetSections, type SheetSection } from "@/lib/tex";
import { useLoad } from "@/lib/use-load";

export const AiFill = () => (
  <Suspense fallback={<Loading />}>
    <Gate>{(me) => <Load me={me} />}</Gate>
  </Suspense>
);

function Load({ me }: { me: Me }) {
  const id = useSearchParams().get("id") ?? "";
  const loaded = useLoad(() => Promise.all([api.resume(id), api.sections()]));
  if (loaded.error !== null) return <LoadFailed error={loaded.error} retry={loaded.retry} />;
  if (!loaded.data) return <Loading />;
  return <Steps me={me} first={loaded.data[0]} sections={loaded.data[1]} />;
}

/** Sections most resumes have. When one is empty, it is worth asking about. */
const EXPECTED: Kind[] = ["projects", "experience", "education", "tech_stack", "certificates"];
const filled = (section: Section) => Boolean(section.active?.text.trim());

function Steps({ me, first, sections }: { me: Me; first: Resume; sections: Section[] }) {
  const { refresh } = useSession();
  const ready = sections.filter(filled);
  const missing = sections.filter((s) => !filled(s) && EXPECTED.includes(s.kind));
  const waiting = sections.filter((s) => s.pending);

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [on, setOn] = useState(
    () => new Set(ready.map((s) => s.kind).filter((kind) => EXPECTED.includes(kind))),
  );
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [resume, setResume] = useState(first);
  const [busy, setBusy] = useState<"" | "checking" | "filling">("");
  const [failure, setFailure] = useState("");

  const chosen = [...on, ...missing.map((s) => s.kind)];
  const editorLink = `/editor?id=${first.id}`;

  const fill = async (given: Record<string, string>) => {
    setBusy("filling");
    setFailure("");
    try {
      // The code may have been edited in another tab since this screen opened.
      const now = await api.resume(first.id);
      setResume(await api.fill(first.id, chosen, given, now.revision));
      setStep(2);
    } catch (error) {
      setFailure(explain(error));
    }
    setBusy("");
    refresh().catch(() => {});
  };

  const next = async () => {
    setBusy("checking");
    setFailure("");
    try {
      const asked = await api.checkFill(first.id, chosen);
      setQuestions(asked);
      if (!asked.length) return await fill({});
      setStep(1);
    } catch (error) {
      setFailure(explain(error));
    }
    setBusy("");
  };

  const flip = (kind: Kind, use: boolean) => {
    const next = new Set(on);
    if (use) next.add(kind);
    else next.delete(kind);
    setOn(next);
  };

  const answered = Object.values(answers).some((answer) => answer.trim());
  const heading = "text-[28px] leading-[1.08] font-semibold tracking-[-0.035em] web:text-[40px]";
  const note = "text-[16px] leading-[1.5] text-muted";

  return (
    <div className="flex min-h-dvh flex-col wide:flex-row">
      <div className="flex min-w-0 flex-none flex-col px-24 pt-10 pb-22 web:pt-14 web:pr-56 web:pb-56 web:pl-20 wide:flex-1">
        <header className="-ml-14 flex items-center gap-4 pb-6 web:ml-0 web:gap-12">
          <Link href={editorLink} aria-label="Back to editor" className={iconButton}>
            <ArrowLeft />
          </Link>
          <span className="text-[18px] font-semibold">AI fill</span>
        </header>
        <main className="flex w-full flex-col gap-20 web:my-auto web:max-w-496 web:gap-36 web:pl-36">
          <div
            role="progressbar"
            aria-label="Step"
            aria-valuemin={1}
            aria-valuemax={3}
            aria-valuenow={step + 1}
            className="flex gap-8"
          >
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-4 flex-1 bg-hairline">
                <div
                  className="h-4 origin-left bg-gold transition-transform duration-600 ease-soft"
                  style={{ transform: `scaleX(${step >= i ? 1 : 0})` }}
                />
              </div>
            ))}
          </div>

          {step === 0 && (
            <div className="up flex flex-col gap-12 web:gap-22">
              <h1 className={heading}>What should AI use?</h1>
              <p className={`hidden web:block ${note}`}>
                {ready.length
                  ? `Choose what goes into ${first.template_name}.`
                  : "Your sections are empty. Add your details first."}
              </p>
              {waiting.length > 0 && (
                <Problem
                  action={
                    <ButtonLink href={`/my-details?open=${waiting[0]!.kind}`}>Review</ButtonLink>
                  }
                >
                  {waiting.length === 1
                    ? `${waiting[0]!.title} has an updated version you have not approved.`
                    : `${waiting.length} sections have updated versions you have not approved.`}
                </Problem>
              )}
              {ready.length > 0 ? (
                <ul>
                  {ready.map((section) => (
                    <li key={section.kind}>
                      <label className="flex min-h-56 items-center gap-14 border-b border-hairline text-[17px] font-semibold web:min-h-64">
                        <input
                          type="checkbox"
                          checked={on.has(section.kind)}
                          onChange={(event) => flip(section.kind, event.target.checked)}
                          className="size-22 accent-umber"
                        />
                        <span className="leading-[1.3]">
                          {section.title}
                          <span className="block text-[14px] font-normal text-muted">
                            {section.file_name}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                  {missing.map((section) => (
                    <li
                      key={section.kind}
                      className="flex min-h-46 items-center gap-14 border-b border-hairline text-[17px] font-semibold last:border-0 web:min-h-56"
                    >
                      <span className="flex-1">{section.title}</span>
                      <Tag>Missing</Tag>
                    </li>
                  ))}
                </ul>
              ) : (
                <ButtonLink look="gold" href="/my-details" className="min-h-54">
                  Add my details
                </ButtonLink>
              )}
              {failure && <Problem>{failure}</Problem>}
              {ready.length > 0 && (
                <Button
                  look="gold"
                  disabled={busy !== "" || on.size === 0}
                  className="min-h-54"
                  onClick={() => void next()}
                >
                  {busy === "" ? "Continue" : busy === "checking" ? "Checking" : "Filling"}
                </Button>
              )}
            </div>
          )}

          {step === 1 && (
            <form
              className="up flex flex-col gap-12 web:gap-22"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                void fill(answers);
              }}
            >
              <h1 className={heading}>
                {questions.length === 1 ? questions[0]!.prompt : "A few details are missing"}
              </h1>
              <p className={note}>
                {questions.length === 1
                  ? questions[0]!.id.startsWith("section:")
                    ? "Your details have none, and this template has a place for them."
                    : "It is not in your details. You can skip it."
                  : "Answer what you like. Anything you leave empty is left out."}
              </p>
              {questions.map((question) => (
                <label
                  key={question.id}
                  className="flex flex-col gap-2 text-[14px] font-semibold text-muted"
                >
                  <span className={questions.length === 1 ? "sr-only" : ""}>{question.prompt}</span>
                  <input
                    value={answers[question.id] ?? ""}
                    maxLength={2000}
                    placeholder={question.hint}
                    disabled={busy !== ""}
                    onChange={(event) =>
                      setAnswers({ ...answers, [question.id]: event.target.value })
                    }
                    className="field h-54 w-full border-b-2 border-mauve bg-transparent text-[19px] font-normal text-ink placeholder:text-taupe"
                  />
                </label>
              ))}
              {failure && <Problem>{failure}</Problem>}
              {busy === "filling" ? (
                <div
                  role="status"
                  className="flex min-h-62 flex-col justify-center gap-10 text-[16px] font-semibold"
                >
                  Filling your resume
                  <WaitingBar />
                </div>
              ) : (
                <div className="flex gap-12 pt-8">
                  <Button
                    type="submit"
                    look="gold"
                    disabled={!answered}
                    className="min-h-54 flex-1 px-10"
                  >
                    Add and fill
                  </Button>
                  <Button className="min-h-54 flex-1 px-10" onClick={() => void fill({})}>
                    {questions.length === 1 ? "Skip section" : "Skip all"}
                  </Button>
                </div>
              )}
            </form>
          )}

          {step === 2 && (
            <div className="up flex flex-col gap-12 web:gap-22">
              <h1 className={heading}>Your resume is filled.</h1>
              <p role="status" className={note}>
                It was written from your own details. Read it once before you send it.
              </p>
              <Flags flags={resume.flags} title="Check these before you send it" />
              <div className="flex gap-12">
                <ButtonLink look="gold" href={editorLink} className="min-h-54 flex-1 px-10">
                  Open in editor
                </ButtonLink>
                <Button className="min-h-54 flex-1 px-10" onClick={() => setStep(0)}>
                  Start again
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
      <aside
        aria-label="Preview"
        className="flex min-w-0 flex-1 items-start justify-center bg-cream px-20 py-24 web:items-center web:px-32 web:py-48"
      >
        <Sheet
          profile={me.profile!}
          real={step === 2}
          sections={
            step === 2
              ? sheetSections(resume.tex)
              : ready.filter((s) => on.has(s.kind)).map(outline)
          }
        />
      </aside>
    </div>
  );
}

const outline = (section: Section): SheetSection => ({
  title: section.title,
  lines: section
    .active!.text.split("\n")
    .filter((line) => line.trim())
    .slice(0, 8)
    .map((text) => ({ text })),
});

/** A simple picture of the page: grey lines first, then the real words. */
const Sheet = ({
  profile,
  sections,
  real,
}: {
  profile: Profile;
  sections: SheetSection[];
  real: boolean;
}) => (
  <div className="flex w-300 max-w-full flex-none flex-col gap-12 bg-paper px-24 py-26 font-resume text-[13px] leading-[1.5] shadow-sheet web:min-h-560 web:w-420 web:gap-18 web:px-40 web:py-44 web:text-[15px]">
    <div className="text-center wrap-anywhere">
      <div className="text-[24px] leading-[1.2] font-semibold web:text-[31px]">
        {profile.full_name}
      </div>
      {profile.target_role && <div>{profile.target_role}</div>}
      <div>{profile.email}</div>
    </div>
    {sections.map((section, i) => (
      <div key={section.title} className="up">
        <div className="mb-6 border-b-[1.5px] border-umber text-[15px] font-semibold web:text-[17px]">
          {section.title}
        </div>
        {section.lines.map((line, j) =>
          real ? (
            <div
              key={j}
              className="up flex justify-between gap-12 wrap-anywhere"
              style={{ animationDelay: `${Math.min(0.25 + i * 0.3 + j * 0.12, 3)}s` }}
            >
              <span>{line.text}</span>
              {line.date && <span className="flex-none">{line.date}</span>}
            </div>
          ) : (
            <div
              key={j}
              aria-hidden
              className="grow-line my-8 h-6 bg-ghost-line"
              style={{ width: `${Math.min(96, 30 + line.text.length * 1.4)}%` }}
            />
          ),
        )}
      </div>
    ))}
  </div>
);
