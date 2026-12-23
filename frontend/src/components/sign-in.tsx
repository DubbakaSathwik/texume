"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { explain, hasCode } from "@/lib/errors";
import { useSession, useWaking } from "@/lib/session";
import { Dialog } from "./dialog";
import { Button, Problem, textLink } from "./ui";

type Mode = "signUp" | "signIn";
type Problems = { email?: string; password?: string };

const WORDS = {
  signUp: { title: "Create your account", button: "Create account", busy: "Creating account" },
  signIn: { title: "Sign in", button: "Sign in", busy: "Signing in" },
};

/** Quick checks before sending. The backend checks everything again. */
export function checkSignIn(mode: Mode, email: string, password: string): Problems {
  const problems: Problems = {};
  if (!/^[^@\s]+@[^@\s]+\.[^@\s.]+$/.test(email.trim()))
    problems.email = "Enter an email address like name@example.com";
  if (!password) problems.password = "Enter your password";
  else if (mode === "signUp" && password.length < 8) problems.password = "Use 8 characters or more";
  return problems;
}

/** Opens the form, or goes straight to the app when the visitor is already signed in. */
export function SignIn({
  start,
  children,
  className,
}: {
  start: Mode;
  children: ReactNode;
  className: string;
}) {
  const { state } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const me = state.status === "ready" ? state.me : null;

  return (
    <>
      <button
        type="button"
        onClick={() =>
          me ? router.push(me.profile ? "/templates" : "/create-profile") : setOpen(true)
        }
        className={`btn inline-flex items-center justify-center font-semibold ${className}`}
      >
        {me ? "Open Texume" : children}
      </button>
      {open && <Form start={start} onClose={() => setOpen(false)} />}
    </>
  );
}

function Form({ start, onClose }: { start: Mode; onClose: () => void }) {
  const { signIn } = useSession();
  const waking = useWaking();
  const [mode, setMode] = useState(start);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [problems, setProblems] = useState<Problems>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const words = WORDS[mode];

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { elements } = event.currentTarget;
    const complain = (found: Problems) => {
      setProblems(found);
      const first = (["email", "password"] as const).find((name) => found[name]);
      if (first) (elements.namedItem(first) as HTMLInputElement).focus();
      return Boolean(first);
    };
    setFailure("");
    if (complain(checkSignIn(mode, email, password))) return;
    setBusy(true);
    try {
      await signIn(mode, email.trim(), password);
      return; // on the way to the next screen
    } catch (error) {
      if (hasCode(error, "email_taken")) setMode("signIn");
      if (!(error instanceof ApiError && complain(error.fields))) setFailure(explain(error));
    }
    setBusy(false);
  };

  const field = (name: keyof Problems) => ({
    name,
    required: true,
    "aria-invalid": Boolean(problems[name]),
    "aria-describedby": problems[name] ? `sign-in-${name}-problem` : undefined,
    className: `field h-46 w-full border-b-2 bg-transparent text-[18px] font-medium text-ink ${
      problems[name] ? "border-danger" : "border-hairline"
    }`,
  });
  const note = (name: keyof Problems) =>
    problems[name] && (
      <span id={`sign-in-${name}-problem`} className="text-[14px] font-semibold text-danger">
        {problems[name]}
      </span>
    );

  return (
    <Dialog title={words.title} onClose={onClose}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-18">
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-[14px] font-semibold text-muted">
            Email
            <input
              {...field("email")}
              type="email"
              autoComplete="username"
              autoFocus
              maxLength={320}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setProblems({ ...problems, email: undefined });
              }}
            />
          </label>
          {note("email")}
        </div>
        <div className="flex flex-col gap-4">
          <div className="relative">
            <label className="flex flex-col gap-2 text-[14px] font-semibold text-muted">
              Password
              <input
                {...field("password")}
                type={shown ? "text" : "password"}
                autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                autoCapitalize="none"
                spellCheck={false}
                maxLength={128}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setProblems({ ...problems, password: undefined });
                }}
                style={{ paddingRight: 64 }}
              />
            </label>
            <button
              type="button"
              aria-pressed={shown}
              aria-label="Show password"
              onClick={() => setShown(!shown)}
              className="btn absolute right-0 bottom-1 min-h-44 px-8 text-[14px] font-semibold text-ink"
            >
              {shown ? "Hide" : "Show"}
            </button>
          </div>
          {note("password")}
          {mode === "signUp" && (
            <p className="pt-4 text-[14px] leading-[1.45] text-muted">
              Use 8 characters or more, and keep it safe. It cannot be reset by email yet.
            </p>
          )}
        </div>
        {failure && <Problem>{failure}</Problem>}
        <Button type="submit" look="gold" disabled={busy} className="min-h-54">
          {busy ? words.busy : words.button}
        </Button>
        {busy && waking && (
          <p role="status" className="text-[15px] leading-[1.45] text-muted">
            Starting the server. It sleeps when nobody is using it. This can take about a minute.
          </p>
        )}
        <p className="text-[15px] text-muted">
          {mode === "signUp" ? "Already have an account? " : "New to Texume? "}
          <button
            type="button"
            disabled={busy}
            className={textLink}
            onClick={() => {
              setMode(mode === "signUp" ? "signIn" : "signUp");
              setProblems({});
              setFailure("");
            }}
          >
            {mode === "signUp" ? "Sign in" : "Create an account"}
          </button>
        </p>
      </form>
    </Dialog>
  );
}
