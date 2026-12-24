import type { ReactNode } from "react";
import { FilesDemo, TemplateDemo } from "@/components/landing-demos";
import { SignIn } from "@/components/sign-in";
import { FileIcon, Plus } from "@/components/icons";
import { Thumb } from "@/components/thumb";
import { Wordmark } from "@/components/ui";

const LINKS = [
  ["#how", "How it works"],
  ["#templates", "Templates"],
  ["#files", "Section files"],
  ["#questions", "Questions"],
] as const;

const NAMES = [
  "Projects",
  "Experience",
  "Education",
  "Tech stack",
  "Certificates",
  "Interests",
  "Hobbies",
];

const QUESTIONS = [
  [
    "Will AI make things up?",
    "It is told to use only your text. Texume then checks names, numbers and dates against what you wrote, marks anything it cannot find, and waits for you to approve each section.",
  ],
  [
    "Where does my text go?",
    "Your account and resumes are saved in Texume's database, and no other user can open them. When you use an AI button, pictures and PDFs go to Google's Gemini, and text goes to Groq. NVIDIA is the backup for both. An ATS score sends your resume's text to all three, without your name and contact details. Leave out anything you do not want to share, such as ID numbers.",
  ],
  [
    "Can I bring my own template?",
    "Yes. Upload an image or PDF and AI rebuilds the layout as LaTeX that you can edit.",
  ],
  [
    "Do I need to know LaTeX?",
    "No. AI fill does the whole page. The code is there if you want to fine-tune it.",
  ],
  [
    "Can ATS software read my resume?",
    "The ready-made templates use one column and real text in a clear order, which is what that software reads best. If you add your own design with a sidebar, some of that software may mix up its columns.",
  ],
  [
    "Which files can I upload?",
    "A PNG, JPG or PDF of a resume whose look you want. Your history goes in as pasted text.",
  ],
];

const nav = "underline-link py-12 text-ink no-underline";
const h2 =
  "text-[33px] leading-[1.08] font-semibold tracking-[-0.035em] text-balance web:text-[48px]";
const h3 = "text-[21px] leading-[1.25] font-semibold tracking-[-0.02em] web:text-[23px]";
const lead = "text-[17px] leading-[1.5] text-muted web:text-[18px]";
const pad = "px-24 py-64 web:px-56 web:py-104";

export function Landing() {
  return (
    <div className="overflow-clip bg-cream">
      <header className="flex items-center justify-between gap-16 px-24 py-14 web:px-56 web:py-22">
        <Wordmark />
        <nav aria-label="Main" className="hidden gap-30 text-[15px] font-medium wide:flex">
          {LINKS.map(([href, text]) => (
            <a key={href} href={href} className={nav}>
              {text}
            </a>
          ))}
        </nav>
        <SignIn
          start="signIn"
          className="min-h-46 rounded-[10px] bg-umber px-18 text-[15px] text-ground"
        >
          Sign in
        </SignIn>
      </header>

      <main>
        <Hero />
        <Marquee />
        <Steps />
        <section
          id="templates"
          className={`flex flex-col gap-40 wide:flex-row wide:items-center wide:gap-72 ${pad}`}
        >
          <TemplateDemo
            intro={
              <>
                <h2 className={h2}>Same details, any look</h2>
                <p className={lead}>
                  Tap a template. Your words stay put while the page changes around them.
                </p>
              </>
            }
          />
        </section>
        <section id="files" className={`flex flex-col gap-32 bg-ground web:gap-48 ${pad}`}>
          <div className="flex flex-col justify-between gap-x-60 gap-y-18 wide:flex-row wide:items-end">
            <h2 className={`flex-1 ${h2}`}>
              Every section
              <br /> keeps its own file
            </h2>
            <p className={`flex-1 ${lead}`}>
              Each section is saved as a .md file that you can read, edit and download. Update it
              once, and it is ready for your next resume.
            </p>
          </div>
          <FilesDemo />
        </section>
        <Dark />
        <section
          id="questions"
          className={`flex flex-col gap-28 bg-ground wide:flex-row wide:gap-72 ${pad}`}
        >
          <h2 className={`flex-1 ${h2}`}>Good questions</h2>
          <div className="min-w-0 wide:flex-2">
            {QUESTIONS.map(([question, answer], i) => (
              <details key={question} open={i === 0} className="faq border-t border-mauve">
                <summary className="flex min-h-64 list-none items-center justify-between gap-16 text-[18px] font-semibold tracking-[-0.01em] web:text-[20px]">
                  {question}
                  <Plus />
                </summary>
                <div className="pr-36 pb-22 text-[17px] leading-[1.55] text-muted">{answer}</div>
              </details>
            ))}
          </div>
        </section>
      </main>

      <div className="flex flex-col gap-56 bg-gold px-24 pt-64 pb-40 web:gap-88 web:px-56 web:pt-96 web:pb-48">
        <section className="flex flex-col items-start justify-between gap-32 wide:flex-row wide:items-end">
          <h2 className="text-[42px] leading-[1.02] font-semibold tracking-[-0.045em] text-balance web:text-[76px]">
            Update a project once.
            <br className="hidden web:block" /> Use it in every new resume.
          </h2>
          <SignIn
            start="signUp"
            className="min-h-58 flex-none rounded-[12px] bg-ink px-28 text-[17px] text-ground"
          >
            Create your account
          </SignIn>
        </section>
        <footer className="flex flex-col justify-between gap-x-60 gap-y-24 border-t-[1.5px] border-ink pt-24 text-[16px] leading-[1.55] wide:flex-row">
          <div>
            <Wordmark className="block pb-10" />
            Designed and built by Dubbaka Sathwik, CSIT student in Hyderabad.
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-28 font-medium">
            {LINKS.map(([href, text]) => (
              <a key={href} href={href} className={nav}>
                {text}
              </a>
            ))}
          </nav>
        </footer>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="flex flex-col gap-52 px-24 pt-26 pb-92 web:gap-60 web:px-56 web:pt-44 web:pb-96 wide:flex-row wide:items-center wide:gap-40">
      <div className="flex min-w-0 flex-col items-start gap-22 web:gap-28 wide:flex-[1.08]">
        <h1 className="text-[43px] leading-[1.04] font-semibold tracking-[-0.045em] web:text-[clamp(60px,5.8vw,74px)]">
          {["Paste your story.", "Get a resume."].map((line, i) => (
            <span key={line} className="-mt-[0.06em] block overflow-hidden pb-[0.14em]">
              <span className="headline-line block" style={{ animationDelay: `${i * 0.12}s` }}>
                {line}
              </span>
            </span>
          ))}
        </h1>
        <p
          className="up max-w-460 text-[17px] leading-[1.55] text-muted web:text-[19px]"
          style={{ animationDelay: ".35s" }}
        >
          Paste your portfolio, old resume or notes. AI sorts them into sections, then fills any
          LaTeX template you like.
        </p>
        <div
          className="up flex flex-wrap items-center gap-x-24 gap-y-10"
          style={{ animationDelay: ".5s" }}
        >
          <SignIn
            start="signUp"
            className="min-h-58 rounded-[11px] bg-gold px-28 text-[17px] text-ink"
          >
            Create your account
          </SignIn>
          <a
            href="#how"
            className="py-12 text-[16px] font-semibold text-ink underline decoration-mauve decoration-[1.5px] underline-offset-6"
          >
            See how it works
          </a>
        </div>
        <div className="up text-[15px] text-muted" style={{ animationDelay: ".65s" }}>
          Downloads as a PDF with real, selectable text
        </div>
      </div>
      <div className="flex min-w-0 justify-center wide:flex-1">
        <SortingPage />
      </div>
    </section>
  );
}

/** Where each line starts before it sorts itself into place, and its delay. */
const SCATTER = [
  [-150, 70, -7],
  [120, -40, 5],
  [-130, 190, 8],
  [140, 90, -6],
  [-120, -150, -5],
  [130, 60, 7],
  [-140, -40, 6],
  [90, -270, -8],
];

function Line({
  n,
  className = "",
  children,
}: {
  n: number;
  className?: string;
  children: ReactNode;
}) {
  const [x = 0, y = 0, r = 0] = SCATTER[n]!;
  return (
    <div
      className={`sorting-line [--x:calc(var(--sx)*.3)] web:[--x:var(--sx)] ${className}`}
      style={
        {
          "--sx": `${x}px`,
          "--y": `${y}px`,
          "--r": `${r}deg`,
          animationDelay: `${n * 0.15}s`,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <>
    <div className="mt-9 font-semibold web:mt-13">{children}</div>
    <div className="sorting-rule h-2 bg-gold" />
  </>
);

const corner = "absolute size-14 border-taupe";
const FLOATS = [
  ["projects.md", "-left-14 -top-26 -rotate-4 web:-left-100 web:top-78", "0s"],
  [
    "education.md",
    "-right-14 -bottom-26 rotate-3 web:-right-96 web:top-262 web:bottom-auto",
    "-2s",
  ],
  ["experience.md", "-left-16 -bottom-28 rotate-2 web:-left-140 web:bottom-64", "-4s"],
];

const SortingPage = () => (
  <div className="relative" aria-hidden>
    <div className={`${corner} -top-22 -left-22 border-t-[1.5px] border-l-[1.5px]`} />
    <div className={`${corner} -top-22 -right-22 border-t-[1.5px] border-r-[1.5px]`} />
    <div className={`${corner} -bottom-22 -left-22 border-b-[1.5px] border-l-[1.5px]`} />
    <div className={`${corner} -right-22 -bottom-22 border-r-[1.5px] border-b-[1.5px]`} />
    <div className="flex w-280 flex-col gap-5 bg-paper px-24 py-26 font-resume text-[12.5px] leading-[1.5] shadow-sheet web:w-380 web:px-34 web:py-36 web:text-[14.5px]">
      <Line n={0} className="text-center text-[23px] leading-[1.2] font-semibold web:text-[28px]">
        Asha Rao
      </Line>
      <Line n={1} className="text-center">
        Full-stack developer, Hyderabad
      </Line>
      <Heading>Projects</Heading>
      <Line n={2}>
        <b className="font-semibold">Weather Desk</b>, live demo
      </Line>
      <Line n={3}>Shows city forecasts from a public API</Line>
      <Line n={4}>Saves favourite places for each user</Line>
      <Heading>Experience</Heading>
      <Line n={5}>Web intern, built the event sign-up pages</Line>
      <Heading>Education</Heading>
      <Line n={6}>B.E. Computer Science and IT</Line>
      <Heading>Tech stack</Heading>
      <Line n={7}>Python, FastAPI, React, MongoDB</Line>
    </div>
    {FLOATS.map(([name, place, delay]) => (
      <div
        key={name}
        className={`float absolute flex items-center gap-8 rounded-[9px] bg-umber px-13 py-10 font-code text-[13px] text-ground shadow-[0_16px_26px_-14px_rgba(43,37,30,.7)] ${place}`}
        style={{ animationDelay: delay }}
      >
        <FileIcon size={17} className="text-code-command" />
        {name}
      </div>
    ))}
    <div className="absolute inset-x-0 -bottom-58 text-center text-[14px] text-muted web:-bottom-44">
      A4, 210 × 297 mm
    </div>
  </div>
);

const Marquee = () => (
  <div aria-hidden className="overflow-hidden bg-umber py-16 text-cream web:py-22">
    <div className="marquee flex w-max text-[19px] font-medium tracking-[-0.02em] web:text-[25px]">
      {[0, 1, 2, 3].map((copy) => (
        <div key={copy} className="flex items-center gap-34 pr-34">
          {NAMES.map((name) => (
            <span key={name} className="flex items-center gap-34">
              {name}
              <span className="size-9 bg-gold" />
            </span>
          ))}
        </div>
      ))}
    </div>
  </div>
);

function Step({
  n,
  title,
  picture,
  children,
}: {
  n: number;
  title: string;
  picture: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="reveal flex flex-col gap-12 border-t-[1.5px] border-ink pt-18">
      <div className="text-[15px] font-semibold">Step {n}</div>
      <div aria-hidden className="flex h-160 items-center">
        {picture}
      </div>
      <h3 className={h3}>{title}</h3>
      <p className="text-[16px] leading-[1.5] text-muted">{children}</p>
    </li>
  );
}

const Steps = () => (
  <section id="how" className={`flex flex-col gap-36 bg-ground web:gap-56 ${pad}`}>
    <h2 className={h2}>From a messy paste to a finished page</h2>
    <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-40 web:gap-48">
      <Step
        n={1}
        title="Paste everything"
        picture={
          <div className="flex flex-col items-start gap-9 text-[14px] font-semibold">
            <div className="rounded-[8px] bg-umber px-14 py-9 text-ground">Projects</div>
            <div className="ml-34 rounded-[8px] bg-cream px-14 py-9">Experience</div>
            <div className="ml-68 rounded-[8px] bg-gold px-14 py-9">Education</div>
          </div>
        }
      >
        Your portfolio, notes or an old resume. AI files each part under the right section, and you
        approve it.
      </Step>
      <Step
        n={2}
        title="Pick or upload a template"
        picture={
          <>
            <div className="relative flex h-134 w-104 flex-col gap-7 overflow-hidden bg-white px-12 py-13 shadow-[0_0_0_1px_var(--color-hairline)]">
              <Thumb look="classic" repeat={false} />
              <div className="scan absolute inset-x-0 top-[40%] h-2 bg-gold" />
            </div>
            <div className="pl-22 font-code text-[12.5px] leading-[1.9] text-muted">
              \resumeheader
              <br />
              \section{"{Projects}"}
              <br />
              \section{"{Education}"}
            </div>
          </>
        }
      >
        Start with an ATS-friendly one, or drop an image or PDF and AI rebuilds it as real LaTeX.
      </Step>
      <Step
        n={3}
        title="Check and download"
        picture={
          <>
            <svg width="108" height="108" viewBox="0 0 100 100" fill="none" strokeWidth="7">
              <circle cx="50" cy="50" r="42" className="stroke-cream" />
              <circle
                cx="50"
                cy="50"
                r="42"
                strokeLinecap="round"
                strokeDasharray="264"
                strokeDashoffset="34"
                transform="rotate(-90 50 50)"
                className="ring stroke-gold"
              />
              <path
                d="M36 51l10 10 19-21"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-umber"
              />
            </svg>
            <div className="pl-22 text-[14.5px] leading-[2] font-medium">
              See every page
              <br />
              Errors explained
              <br />
              Text stays selectable
            </div>
          </>
        }
      >
        Read the preview, let AI fix any LaTeX error, and download a clean PDF.
      </Step>
    </ol>
  </section>
);

const CODE = [
  ["\\section", "{Projects}"],
  ["\\entry", "{Weather Desk}{Live demo}{2026}"],
  ["\\point", "{Shows city forecasts}"],
  ["\\point", "{Saves favourite places}"],
];

const Dark = () => (
  <section
    className={`on-dark flex flex-col gap-56 bg-umber text-ground wide:flex-row wide:gap-80 ${pad}`}
  >
    <div className="reveal flex min-w-0 flex-col gap-20 wide:flex-[1.3]">
      <div
        aria-hidden
        className="flex min-h-150 flex-col justify-center font-code text-[13px] leading-[2.1] whitespace-pre web:min-h-200 web:text-[16px]"
      >
        {CODE.map(([command, rest], i) => (
          <div key={i}>
            <span className="inline-block w-32 text-code-number">{i + 6}</span>
            <span className="text-code-command">{command}</span>
            {rest}
          </div>
        ))}
        <div>
          <span className="inline-block w-32 text-code-number">10</span>
          <span className="caret inline-block h-18 w-9 bg-gold align-middle" />
        </div>
      </div>
      <h3 className={h3}>Write the LaTeX, or never look at it</h3>
      <p className="max-w-520 text-[16px] leading-[1.55] text-cream">
        The full code editor is there when you want it. When something breaks the page, AI can fix
        the error for you.
      </p>
    </div>
    <div className="reveal flex min-w-0 flex-col gap-20 wide:flex-1">
      <div
        aria-hidden
        className="flex min-h-150 flex-col justify-center gap-12 text-[16px] leading-[1.45] web:min-h-200"
      >
        <div className="max-w-300 self-start rounded-[14px_14px_14px_4px] bg-ground px-16 py-13 text-ink">
          Any certificates to add?
        </div>
        <div className="self-end rounded-[14px_14px_4px_14px] bg-gold px-16 py-13 font-semibold text-ink">
          Python basics, Campus Lab
        </div>
      </div>
      <h3 className={h3}>It asks before it guesses</h3>
      <p className="text-[16px] leading-[1.55] text-cream">
        If a detail is missing, Texume asks you. You can always skip.
      </p>
    </div>
  </section>
);
