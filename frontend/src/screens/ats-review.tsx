"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { SaveStatus } from "@/components/auto-save";
import { Gate, LoadFailed, Loading } from "@/components/gate";
import { Alert, ArrowLeft, Check } from "@/components/icons";
import { Button, ButtonLink, iconButton, Problem, Segmented, WaitingBar } from "@/components/ui";
import { ago } from "@/lib/ago";
import { api, ApiError, type AtsReview, type Level, type Me, type Resume } from "@/lib/api";
import { explain, hasCode } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { fetchKept, useKeptForm } from "@/lib/use-kept";
import { useLoad } from "@/lib/use-load";

export const Review = () => (
  <Suspense fallback={<Loading />}>
    <Gate>{(me) => <Load me={me} />}</Gate>
  </Suspense>
);

const NAME = { gemini: "Gemini", groq: "Groq", nvidia: "NVIDIA" };
const MAX_JOB = 6000;

function Load({ me }: { me: Me }) {
  const id = useSearchParams().get("id") ?? "";
  const loaded = useLoad(() =>
    Promise.all([api.resume(id), api.lastReview(id), fetchKept(`review:${id}`)]),
  );
  if (loaded.error !== null) return <LoadFailed error={loaded.error} retry={loaded.retry} />;
  if (!loaded.data) return <Loading />;
  const [resume, last, kept] = loaded.data;
  return <Screen me={me} resume={resume} last={last} kept={kept} />;
}

type Form = { role: string; level: Level; job: string };

function Screen({
  me,
  resume,
  last,
  kept,
}: {
  me: Me;
  resume: Resume;
  last: AtsReview | null;
  kept: string;
}) {
  const { refresh } = useSession();
  const [made, setMade] = useState(last);
  const [revision, setRevision] = useState(resume.revision);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [problems, setProblems] = useState<Partial<Record<keyof Form, string>>>({});
  const start = useMemo<Form>(
    () =>
      made ?? {
        role: me.profile?.target_role ?? "",
        level: resume.plan?.level ?? "student",
        job: "",
      },
    [made, me, resume],
  );
  const form = useKeptForm(
    `review:${resume.id}`,
    kept,
    useMemo<Form>(() => ({ role: start.role, level: start.level, job: start.job }), [start]),
  );
  const { role, level, job } = form.value;
  const student = level === "student";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: typeof problems = {};
    if (role.trim().length < 2) found.role = "Add the role you want";
    if (!student && job.trim().length < 40) found.job = "Paste the job description";
    setProblems(found);
    if (found.role || found.job) return;
    setBusy(true);
    setFailure(null);
    try {
      const now = await api.resume(resume.id);
      const result = await api.review(resume.id, { role, level, job, revision: now.revision });
      setMade(result);
      setRevision(now.revision);
      void form.clear(); // what was asked is kept with the review
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) setProblems(error.fields);
      else setFailure(error);
    }
    setBusy(false);
    refresh().catch(() => {});
  };

  const input =
    "field w-full rounded-[10px] border-[1.5px] bg-paper px-14 text-[16px] font-normal text-ink placeholder:text-taupe";
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-1120 flex-col gap-20 px-24 pt-10 pb-56 web:pt-20">
      <header className="-ml-14 flex items-center gap-4">
        <Link href={`/editor?id=${resume.id}`} aria-label="Back to editor" className={iconButton}>
          <ArrowLeft />
        </Link>
        <span className="text-[18px] font-semibold">{resume.template_name}</span>
      </header>
      <main className="flex flex-col gap-32">
        <div className="flex max-w-680 flex-col gap-10">
          <h1 className="text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] web:text-[46px]">
            ATS score
          </h1>
          <p className="text-[16px] leading-[1.5] text-muted web:text-[18px]">
            Three AIs review your resume separately. Then one more review weighs all three. This is
            an AI estimate, not the score of a real company&apos;s software.
          </p>
        </div>

        <form
          noValidate
          onSubmit={submit}
          aria-label="What to review for"
          className="flex max-w-680 flex-col gap-18"
        >
          <div className="self-start">
            <Segmented<Level>
              label="I am"
              options={[
                { value: "student", label: "Student or fresher" },
                { value: "experienced", label: "Experienced" },
              ]}
              value={level}
              onChange={(next) => {
                setProblems({});
                form.update({ level: next });
              }}
            />
          </div>
          <Field label="Role you want" problem={problems.role} id="role">
            <input
              value={role}
              maxLength={120}
              disabled={busy}
              placeholder="For example, Backend developer"
              aria-invalid={Boolean(problems.role)}
              aria-describedby={problems.role ? "role-problem" : undefined}
              onChange={(event) => form.update({ role: event.target.value })}
              className={`${input} h-50 ${problems.role ? "border-danger" : "border-hairline"}`}
            />
          </Field>
          <Field
            label={student ? "Job description (optional)" : "Job description"}
            problem={problems.job}
            id="job"
          >
            <textarea
              value={job}
              maxLength={MAX_JOB}
              rows={6}
              disabled={busy}
              placeholder="Paste the advert here"
              aria-invalid={Boolean(problems.job)}
              aria-describedby={problems.job ? "job-problem" : undefined}
              onChange={(event) => form.update({ job: event.target.value })}
              className={`${input} resize-y py-12 leading-[1.5] ${problems.job ? "border-danger" : "border-hairline"}`}
            />
          </Field>
          <p className="text-[14px] leading-[1.5] text-muted">
            Your resume&apos;s text and the job description go to Google&apos;s Gemini, Groq and
            NVIDIA. Your name, email, phone and links are taken out first.
          </p>
          {failure !== null && (
            <Problem
              action={
                hasCode(failure, "latex_error") && (
                  <ButtonLink href={`/editor?id=${resume.id}`}>Open in editor</ButtonLink>
                )
              }
            >
              {explain(failure)}
            </Problem>
          )}
          {busy ? (
            <div role="status" className="flex flex-col gap-10 text-[16px] font-semibold">
              Three AIs are reading your resume. This can take a minute.
              <WaitingBar />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-18 gap-y-6">
              <Button
                type="submit"
                look="gold"
                className="min-h-54 px-30"
                disabled={me.ai_actions_left < 1}
              >
                {me.ai_actions_left < 1
                  ? "No AI actions left today"
                  : made
                    ? "Score again"
                    : "Get my score"}
              </Button>
              <SaveStatus autosave={form.autosave} />
            </div>
          )}
        </form>

        {made && !busy && <Results made={made} changed={revision !== made.resume_revision} />}
      </main>
    </div>
  );
}

const Field = ({
  label,
  problem,
  id,
  children,
}: {
  label: string;
  problem?: string;
  id: string;
  children: ReactNode;
}) => (
  <label className="flex flex-col gap-6 text-[15px] font-semibold">
    {label}
    {children}
    {problem && (
      <span id={`${id}-problem`} className="text-[14px] text-danger">
        {problem}
      </span>
    )}
  </label>
);

function Results({ made, changed }: { made: AtsReview; changed: boolean }) {
  const { checks, reviews, final } = made.result;
  const missing = reviews.filter((r) => !r.review).map((r) => NAME[r.service]);
  return (
    <div className="up flex flex-col gap-28">
      <div role="status" className="text-[15px] text-muted">
        For {made.role}, {ago(made.made_at)}.
        {changed && (
          <b className="font-semibold text-ink"> Your resume has changed since this review.</b>
        )}
      </div>
      {missing.length > 0 && (
        <Problem>
          {missing.join(" and ")} did not answer this time. The score uses the others.
        </Problem>
      )}
      {final && (
        <section
          aria-label="Final review"
          className="flex flex-col gap-22 rounded-[18px] bg-umber p-24 text-ground web:p-32"
        >
          <Score title="Final review" score={final.score} big />
          <p className="max-w-680 text-[17px] leading-[1.5]">{final.summary}</p>
          <div className="grid gap-22 web:grid-cols-3">
            <Points title="Fix first" items={final.fix_first} />
            <Points title="They agree" items={final.agree} />
            <Points title="Where they differ" items={final.differ} />
          </div>
          <p className="text-[14px] text-cream">Add only what is true about you.</p>
        </section>
      )}
      <section aria-label="Measured in your PDF" className="flex flex-col gap-12">
        <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Measured in your PDF</h2>
        <ul className="grid gap-x-28 web:grid-cols-2 wide:grid-cols-3">
          {checks.map((check) => (
            <li
              key={check.name}
              className="flex min-h-52 items-center gap-10 border-b border-hairline text-[15px]"
            >
              {check.ok ? <Check size={18} /> : <Alert size={18} className="text-danger" />}
              <span>
                <b className="font-semibold">{check.name}</b>
                <span className="sr-only">{check.ok ? ", good" : ", needs a look"}</span>
                <span className="block text-[14px] text-muted">{check.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid items-start gap-18 wide:grid-cols-3">
        {reviews.map(
          ({ service, review }) =>
            review && (
              <section
                key={service}
                aria-label={`Review by ${NAME[service]}`}
                className="flex min-w-0 flex-col gap-18 rounded-[18px] bg-cream p-22"
              >
                <Score title={NAME[service]} score={review.score} />
                <p className="text-[15px] leading-[1.5]">{review.summary}</p>
                <Points title="Strengths" items={review.strengths} />
                <Points title="Layout" items={review.layout} />
                <Points title="Missing" items={review.missing} />
                {review.missing_words && review.missing_words.length > 0 && (
                  <div className="flex flex-col gap-8">
                    <h3 className="text-[15px] font-semibold">Words not in your resume</h3>
                    <ul className="flex flex-wrap gap-6">
                      {review.missing_words.map((word) => (
                        <li
                          key={word}
                          className="rounded-[7px] bg-paper px-9 py-4 text-[14px] wrap-anywhere"
                        >
                          {word}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <Points title="Fix first" items={review.fix_first} />
              </section>
            ),
        )}
      </div>
    </div>
  );
}

const Score = ({ title, score, big = false }: { title: string; score: number; big?: boolean }) => (
  <div className="flex flex-col gap-10">
    <div className="flex items-baseline justify-between gap-12">
      <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h2>
      <span>
        <b
          className={`font-semibold tracking-[-0.04em] ${big ? "text-[56px] leading-none" : "text-[34px] leading-none"}`}
        >
          {score}
        </b>
        <span className="text-[15px]"> out of 100</span>
      </span>
    </div>
    <div aria-hidden className={`h-6 rounded-full ${big ? "bg-muted" : "bg-hairline"}`}>
      <div className="h-6 rounded-full bg-gold" style={{ width: `${score}%` }} />
    </div>
  </div>
);

const Points = ({ title, items = [] }: { title: string; items?: string[] }) =>
  items.length > 0 && (
    <div className="flex min-w-0 flex-col gap-6">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <ul className="flex list-disc flex-col gap-6 pl-18 text-[15px] leading-[1.45]">
        {items.map((item, i) => (
          <li key={i} className="wrap-anywhere">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
