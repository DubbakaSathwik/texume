"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { SaveStatus } from "@/components/auto-save";
import { Gate, Loading } from "@/components/gate";
import { Button, Problem, textLink, Wordmark } from "@/components/ui";
import { api, ApiError, type Me, type Profile } from "@/lib/api";
import { explain } from "@/lib/errors";
import { useSession } from "@/lib/session";
import { fetchKept, useKeptForm } from "@/lib/use-kept";
import { useLoad } from "@/lib/use-load";

type Field = {
  name: keyof Profile;
  label: string;
  required?: boolean;
  type?: string;
  autoComplete?: string;
  max: number;
};

const FIELDS: Field[] = [
  { name: "profile_name", label: "Profile name", required: true, max: 80 },
  {
    name: "target_role",
    label: "Target role",
    autoComplete: "organization-title",
    max: 120,
  },
  { name: "full_name", label: "Full name", required: true, autoComplete: "name", max: 120 },
  {
    name: "email",
    label: "Email",
    required: true,
    type: "email",
    autoComplete: "email",
    max: 320,
  },
  { name: "portfolio_url", label: "Portfolio link", autoComplete: "url", max: 300 },
  { name: "github_url", label: "GitHub", max: 300 },
];

/** Quick checks before sending. The backend checks everything again. */
export function checkProfile(profile: Profile): Partial<Record<keyof Profile, string>> {
  const problems: Partial<Record<keyof Profile, string>> = {};
  for (const field of FIELDS)
    if (field.required && !profile[field.name].trim())
      problems[field.name] = `Add your ${field.label.toLowerCase()}`;
  if (!problems.email && !/^[^@\s]+@[^@\s]+\.[^@\s.]+$/.test(profile.email.trim()))
    problems.email = "Enter an email address like name@example.com";
  for (const name of ["portfolio_url", "github_url"] as const)
    if (
      profile[name].trim() &&
      !/^(https?:\/\/)?[^\s/:@]+\.[^\s/:@]+\S*$/i.test(profile[name].trim())
    )
      problems[name] = "Enter a web address like example.com";
  return problems;
}

export const CreateProfile = () => <Gate>{(me) => <Load me={me} />}</Gate>;

function Load({ me }: { me: Me }) {
  const kept = useLoad(() => fetchKept("profile"));
  return kept.data === null ? <Loading /> : <Form me={me} kept={kept.data} />;
}

function Form({ me, kept }: { me: Me; kept: string }) {
  const router = useRouter();
  const { refresh } = useSession();
  const editing = me.profile !== null;
  const start = useMemo<Profile>(
    () =>
      me.profile ?? {
        profile_name: "",
        target_role: "",
        full_name: "",
        email: me.email,
        portfolio_url: "",
        github_url: "",
      },
    [me],
  );
  const form = useKeptForm("profile", kept, start);
  const profile = form.value;
  const [problems, setProblems] = useState<Partial<Record<string, string>>>({});
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const page = event.currentTarget;
    const found = checkProfile(profile);
    setProblems(found);
    setFailure("");
    const first = FIELDS.find((field) => found[field.name]);
    if (first) return (page.elements.namedItem(first.name) as HTMLInputElement).focus();
    setSaving(true);
    try {
      await api.saveProfile(profile);
      await form.clear();
      await refresh();
      router.push("/templates");
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) setProblems(error.fields);
      else setFailure(explain(error));
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col-reverse justify-end wide:flex-row">
      <div className="flex flex-1 flex-col gap-32 px-24 pt-24 pb-22 web:px-56 web:pt-28 web:pb-48 wide:basis-0 wide:grow-[1.07]">
        <Wordmark className="hidden web:block" />
        <form
          noValidate
          onSubmit={submit}
          className="flex w-full flex-1 flex-col gap-16 web:my-auto web:max-w-520 web:flex-none web:gap-28"
        >
          <div className="flex flex-col gap-10">
            <h1 className="text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] web:text-[46px]">
              {editing ? "Edit your profile" : "Create your profile"}
            </h1>
            <p className="hidden text-[18px] leading-[1.5] text-muted web:block">
              These details go at the top of every new resume.
            </p>
          </div>
          <div className="grid gap-12 web:grid-cols-2 web:gap-x-28 web:gap-y-24">
            {FIELDS.map((field, i) => (
              <label
                key={field.name}
                className="up flex flex-col gap-2 text-[14px] font-semibold text-muted"
                style={{ animationDelay: `${0.1 + i * 0.06}s` }}
              >
                <span>
                  {field.label}
                  {!field.required && <span className="font-normal"> (optional)</span>}
                </span>
                <input
                  name={field.name}
                  type={field.type ?? "text"}
                  autoComplete={field.autoComplete}
                  autoCapitalize={field.name.endsWith("url") ? "none" : undefined}
                  inputMode={field.name.endsWith("url") ? "url" : undefined}
                  maxLength={field.max}
                  required={field.required}
                  value={profile[field.name]}
                  aria-invalid={Boolean(problems[field.name])}
                  aria-describedby={problems[field.name] ? `${field.name}-problem` : undefined}
                  onChange={(event) => {
                    form.update({ [field.name]: event.target.value });
                    setProblems({ ...problems, [field.name]: undefined });
                  }}
                  className={`field h-46 w-full border-b-2 bg-transparent text-[18px] font-medium text-ink ${
                    problems[field.name] ? "border-danger" : "border-hairline"
                  }`}
                />
                {problems[field.name] && (
                  <span id={`${field.name}-problem`} className="pt-4 text-danger">
                    {problems[field.name]}
                  </span>
                )}
              </label>
            ))}
          </div>
          {failure && <Problem>{failure}</Problem>}
          <SaveStatus
            autosave={form.autosave}
            idle={form.found ? "We kept what you typed last time." : ""}
          />
          <div className="mt-auto flex flex-wrap items-center gap-x-20 gap-y-8 web:mt-0">
            <Button
              type="submit"
              look="gold"
              disabled={saving}
              className="min-h-54 flex-1 web:flex-none web:px-30"
            >
              {saving ? "Saving" : editing ? "Save profile" : "Create profile"}
            </Button>
            {editing ? (
              <button
                type="button"
                className={textLink}
                onClick={() => {
                  void form.clear();
                  router.push("/templates");
                }}
              >
                Cancel
              </button>
            ) : (
              <p className="hidden text-[15px] leading-[1.5] text-muted web:block">
                You can edit all of this later.
              </p>
            )}
          </div>
        </form>
      </div>
      <Preview profile={profile} />
    </main>
  );
}

const LINES: [height: number, width: number][] = [
  [7, 28],
  [4, 100],
  [4, 88],
  [7, 34],
  [4, 94],
  [4, 100],
  [4, 70],
  [7, 30],
  [4, 82],
  [7, 24],
  [4, 90],
  [4, 60],
];

/** The top of a page that updates as you type. */
const Preview = ({ profile }: { profile: Profile }) => (
  <div className="flex h-190 flex-none flex-col items-center justify-end gap-22 overflow-hidden bg-cream web:h-auto web:justify-center web:px-32 web:py-48 wide:grow wide:basis-0">
    <div className="flex h-166 w-270 max-w-full flex-col gap-9 overflow-hidden bg-paper px-24 pt-22 font-resume shadow-sheet web:h-auto web:min-h-540 web:w-400 web:px-38 web:py-44">
      <div className="min-h-25 text-center text-[22px] leading-[1.15] font-semibold wrap-anywhere web:min-h-37 web:text-[32px]">
        {profile.full_name}
      </div>
      <div className="text-center text-[12px] leading-[1.55] wrap-anywhere web:min-h-67 web:text-[14.5px]">
        {profile.target_role && <div>{profile.target_role}</div>}
        <div>{profile.email}</div>
        <div className="hidden web:block">
          {[profile.portfolio_url, profile.github_url]
            .filter(Boolean)
            .map((url) => url.replace(/^https?:\/\//, ""))
            .join(", ")}
        </div>
      </div>
      {LINES.map(([height, width], i) => (
        <div
          key={i}
          aria-hidden
          className={`grow-line flex-none ${height === 7 ? "mt-8 bg-mauve web:mt-16" : "bg-ghost-line"}`}
          style={{ height, width: `${width}%`, animationDelay: `${0.3 + i * 0.06}s` }}
        />
      ))}
    </div>
    <div className="hidden text-[14px] text-muted web:block">Updates as you type</div>
  </div>
);
