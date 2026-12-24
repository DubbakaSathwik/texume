"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { Flags } from "@/components/flags";
import { SaveStatus } from "@/components/auto-save";
import { Gate, LoadFailed, Loading } from "@/components/gate";
import { ArrowLeft } from "@/components/icons";
import { SectionList } from "@/components/section-list";
import {
  Button,
  ButtonLink,
  iconButton,
  Problem,
  Segmented,
  textLink,
  WaitingBar,
} from "@/components/ui";
import {
  api,
  type Flag,
  type Kind,
  type Level,
  type Me,
  type Plan,
  type Profile,
  type Question,
  type Resume,
  type Section,
  type Suggestion,
} from "@/lib/api";
import { explain } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { filled, move, startingPlan, usualPlan } from "@/lib/section-plan";
import { sheetSections, type SheetSection } from "@/lib/tex";
import { fetchKept, useKeptForm } from "@/lib/use-kept";
import { useLoad } from "@/lib/use-load";

export const AiFill = () => (
  <Suspense fallback={<Loading />}>
    <Gate>{(me) => <Load me={me} />}</Gate>
  </Suspense>
);

function Load({ me }: { me: Me }) {
  const id = useSearchParams().get("id") ?? "";
  const loaded = useLoad(() =>
    Promise.all([api.resume(id), api.sections(), fetchKept(`fill:${id}`)]),
  );
  if (loaded.error !== null) return <LoadFailed error={loaded.error} retry={loaded.retry} />;
  if (!loaded.data) return <Loading />;
  return <Steps me={me} first={loaded.data[0]} sections={loaded.data[1]} kept={loaded.data[2]} />;
}

const NO_ANSWERS: Record<string, string> = {};

function Steps({
  me,
  first,
  sections,
  kept,
}: {
  me: Me;
  first: Resume;
  sections: Section[];
  kept: string;
}) {
  const { refresh } = useSession();
  const ready = sections.filter(filled);
  const waiting = sections.filter((s) => s.pending);

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [plan, setPlan] = useState(() => startingPlan(first.plan, first.template_order, sections));
  const [advice, setAdvice] = useState<Suggestion | null>(null);
  const [drafted, setDrafted] = useState<Flag[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const form = useKeptForm(`fill:${first.id}`, kept, NO_ANSWERS);
  const answers = form.value;
  const [resume, setResume] = useState(first);
  const [busy, setBusy] = useState<"" | "checking" | "filling" | "advising" | "drafting">("");
  const [failure, setFailure] = useState("");

  const chosen = plan.order.filter((kind) => plan.chosen.includes(kind));
  const title = (kind: Kind) => sections.find((s) => s.kind === kind)?.title ?? kind;

  // Remembered shortly after the last change, and when leaving the screen.
  const unsaved = useRef<Plan | null>(null);
  useEffect(() => {
    const save = () => {
      if (unsaved.current) api.saveSections(first.id, unsaved.current).catch(() => {});
      unsaved.current = null;
    };
    const timer = setTimeout(save, 600);
    return () => clearTimeout(timer);
  }, [plan, first.id]);
  useEffect(
    () => () => {
      if (unsaved.current) api.saveSections(first.id, unsaved.current).catch(() => {});
    },
    [first.id],
  );
  const choose = (change: (now: Plan) => Plan) => setPlan((now) => (unsaved.current = change(now)));

  const advise = async () => {
    setBusy("advising");
    setFailure("");
    try {
      setAdvice(await api.suggestSections(first.id, plan.level ?? null));
    } catch (error) {
      setFailure(explain(error));
    }
    setBusy("");
    refresh().catch(() => {});
  };

  const follow = (found: Suggestion) => {
    const kinds = found.sections.map((s) => s.kind);
    choose((now) => ({ ...now, chosen: kinds, order: [...new Set([...kinds, ...now.order])] }));
    setAdvice(null);
  };

  const draft = async (id: string) => {
    setBusy("drafting");
    setFailure("");
    try {
      const { text, flags } = await api.draftObjective(plan.level ?? null);
      form.update({ [id]: text });
      setDrafted(flags);
    } catch (error) {
      setFailure(explain(error));
    }
    setBusy("");
    refresh().catch(() => {});
  };
  const editorLink = `/editor?id=${first.id}`;

  const fill = async (given: Record<string, string>) => {
    setBusy("filling");
    setFailure("");
    try {
      // The code may have been edited in another tab since this screen opened.
      const now = await api.resume(first.id);
      setResume(await api.fill(first.id, chosen, given, now.revision));
      setStep(2);
      void form.clear();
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
              <h1 className={heading}>Which sections do you want?</h1>
              <p className={`hidden web:block ${note}`}>
                {ready.length
                  ? `Tick what goes into ${first.template_name}, and put it in order.`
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
                <>
                  <div className="flex flex-wrap items-center gap-10">
                    <Segmented<Level | "">
                      label="I am"
                      options={[
                        { value: "student", label: "Student or fresher" },
                        { value: "experienced", label: "Experienced" },
                      ]}
                      value={plan.level ?? ""}
                      onChange={(level) => level && choose(() => usualPlan(level, sections))}
                    />
                    <Button
                      disabled={busy !== "" || me.ai_actions_left < 1}
                      onClick={() => void advise()}
                    >
                      {busy === "advising" ? "Thinking" : "Ask AI what to include"}
                    </Button>
                  </div>
                  {busy === "advising" && <WaitingBar />}
                  {advice && (
                    <Advice
                      advice={advice}
                      title={title}
                      onUse={() => follow(advice)}
                      onClose={() => setAdvice(null)}
                    />
                  )}
                  <SectionList
                    rows={plan.order.map((kind) => {
                      const section = sections.find((s) => s.kind === kind);
                      const has = section !== undefined && filled(section);
                      const on = plan.chosen.includes(kind);
                      return {
                        id: kind,
                        title: title(kind),
                        on,
                        note: has ? "Ready" : on ? "Empty. We will ask you for it." : "Empty",
                      };
                    })}
                    onToggle={(id, on) =>
                      choose((now) => ({
                        ...now,
                        chosen: on
                          ? [...now.chosen, id as Kind]
                          : now.chosen.filter((kind) => kind !== id),
                      }))
                    }
                    onMove={(from, to) =>
                      choose((now) => ({ ...now, order: move(now.order, from, to) }))
                    }
                  />
                </>
              ) : (
                <ButtonLink look="gold" href="/my-details" className="min-h-54">
                  Add my details
                </ButtonLink>
              )}
              {failure && <Problem>{failure}</Problem>}
              {ready.length > 0 && (
                <Button
                  look="gold"
                  disabled={busy !== "" || chosen.length === 0}
                  className="min-h-54"
                  onClick={() => void next()}
                >
                  {busy === "checking" ? "Checking" : busy === "filling" ? "Filling" : "Continue"}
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
                <div key={question.id} className="flex flex-col gap-10">
                  <label className="flex flex-col gap-2 text-[14px] font-semibold text-muted">
                    <span className={questions.length === 1 ? "sr-only" : ""}>
                      {question.prompt}
                    </span>
                    {question.id === "section:objective" ? (
                      <textarea
                        value={answers[question.id] ?? ""}
                        maxLength={900}
                        rows={4}
                        placeholder={question.hint}
                        disabled={busy !== ""}
                        onChange={(event) => {
                          setDrafted([]);
                          form.update({ [question.id]: event.target.value });
                        }}
                        className="field w-full resize-y border-b-2 border-mauve bg-transparent py-10 text-[17px] leading-[1.5] font-normal text-ink placeholder:text-taupe"
                      />
                    ) : (
                      <input
                        value={answers[question.id] ?? ""}
                        maxLength={2000}
                        placeholder={question.hint}
                        disabled={busy !== ""}
                        onChange={(event) => form.update({ [question.id]: event.target.value })}
                        className="field h-54 w-full border-b-2 border-mauve bg-transparent text-[19px] font-normal text-ink placeholder:text-taupe"
                      />
                    )}
                  </label>
                  {question.id === "section:objective" && (
                    <div className="flex flex-col gap-8">
                      <Button
                        className="self-start"
                        disabled={busy !== "" || me.ai_actions_left < 1}
                        onClick={() => void draft(question.id)}
                      >
                        {busy === "drafting" ? "Writing" : "Write my objective with AI"}
                      </Button>
                      {busy === "drafting" && <WaitingBar />}
                      <Flags flags={drafted} title="Not in your details. Is it true?" />
                    </div>
                  )}
                </div>
              ))}
              <SaveStatus
                autosave={form.autosave}
                idle={form.found ? "We kept what you typed last time." : ""}
              />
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
                    disabled={!answered || busy !== ""}
                    className="min-h-54 flex-1 px-10"
                  >
                    Add and fill
                  </Button>
                  <Button
                    className="min-h-54 flex-1 px-10"
                    disabled={busy !== ""}
                    onClick={() => void fill({})}
                  >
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
              : chosen.flatMap((kind) => ready.filter((s) => s.kind === kind)).map(outline)
          }
        />
      </aside>
    </div>
  );
}

function Advice({
  advice,
  title,
  onUse,
  onClose,
}: {
  advice: Suggestion;
  title: (kind: Kind) => string;
  onUse: () => void;
  onClose: () => void;
}) {
  return (
    <section
      aria-label="What AI suggests"
      className="up flex flex-col gap-12 rounded-[12px] bg-cream p-16 text-[15px] leading-[1.45]"
    >
      <h2 className="font-semibold">AI suggests this order</h2>
      <ol className="flex list-decimal flex-col gap-6 pl-22">
        {advice.sections.map(({ kind, why }) => (
          <li key={kind}>
            <b className="font-semibold">{title(kind)}</b>
            {why && <span className="block text-[14px] text-muted">{why}</span>}
          </li>
        ))}
      </ol>
      {advice.leave_out.length > 0 && (
        <details>
          <summary className={textLink}>
            Leave out: {advice.leave_out.map((s) => title(s.kind)).join(", ")}
          </summary>
          <ul className="flex flex-col gap-6">
            {advice.leave_out.map(({ kind, why }) => (
              <li key={kind}>
                <b className="font-semibold">{title(kind)}</b> {why}
              </li>
            ))}
          </ul>
        </details>
      )}
      {advice.tip && <p>{advice.tip}</p>}
      <div className="flex gap-8">
        <Button look="dark" onClick={onUse}>
          Use this
        </Button>
        <Button className="bg-paper" onClick={onClose}>
          No thanks
        </Button>
      </div>
    </section>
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
