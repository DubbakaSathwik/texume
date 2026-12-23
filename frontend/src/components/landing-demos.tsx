"use client";

import { useState, type ReactNode } from "react";
import { Check, FileIcon } from "./icons";
import { Thumb } from "./thumb";

const SECTIONS = [
  {
    title: "Projects",
    lines: [
      "Weather Desk, live demo",
      "Shows city forecasts from a public API",
      "Saves favourite places for each user",
    ],
  },
  { title: "Experience", lines: ["Web intern, Campus Lab", "Built the event sign-up pages"] },
  { title: "Education", lines: ["B.E. Computer Science and IT"] },
  { title: "Tech stack", lines: ["Python, FastAPI, React, MongoDB"] },
];

const LOOKS = [
  { id: "classic", name: "Classic" },
  { id: "centered", name: "Centered" },
  { id: "banner", name: "Banner" },
] as const;

export function TemplateDemo({ intro }: { intro: ReactNode }) {
  const [look, setLook] = useState<(typeof LOOKS)[number]["id"]>("classic");
  const centred = look === "centered";
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-24">
        {intro}
        <div className="grid grid-cols-3 gap-x-14 pt-8 web:gap-x-20">
          {LOOKS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-label={`Show the ${name} template`}
              aria-pressed={look === id}
              onClick={() => setLook(id)}
              className="tile flex min-w-0 flex-col gap-8 text-left text-[14px] font-semibold"
            >
              <span
                aria-hidden
                className={`tile-card flex aspect-[1/1.25] w-full flex-col gap-4 overflow-hidden bg-paper px-14 py-16 outline web:gap-5 ${
                  look === id ? "outline-3 outline-gold" : "outline-1 outline-hairline"
                }`}
              >
                <Thumb look={id} repeat={false} />
              </span>
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 justify-center">
        <div
          key={look}
          className="flex min-h-440 w-342 max-w-full flex-col overflow-hidden bg-paper font-resume text-[13.5px] leading-[1.5] shadow-sheet web:min-h-590 web:w-470 web:text-[15.5px]"
        >
          <div
            className={`px-26 pt-26 pb-14 web:px-42 web:pt-40 web:pb-20 ${centred ? "text-center" : ""} ${
              look === "banner" ? "bg-umber text-ground" : ""
            }`}
          >
            <div className="text-[27px] leading-[1.2] font-semibold web:text-[35px]">Asha Rao</div>
            Full-stack developer, asha@example.com
          </div>
          <div className="flex flex-col gap-16 px-26 pt-12 pb-26 web:px-42 web:pt-16 web:pb-40">
            {SECTIONS.map((section, i) => (
              <div key={section.title} className="up" style={{ animationDelay: `${i * 0.07}s` }}>
                <div className={`mb-4 text-[1.12em] font-semibold ${centred ? "text-center" : ""}`}>
                  {section.title}
                </div>
                {section.lines.map((line) => (
                  <div key={line}>{line}</div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

const FILES = [
  { name: "projects.md", title: "Projects", lines: SECTIONS[0]!.lines },
  { name: "experience.md", title: "Experience", lines: SECTIONS[1]!.lines },
  {
    name: "education.md",
    title: "Education",
    lines: ["B.E. Computer Science and IT", "Third year"],
  },
  { name: "certificates.md", title: "Certificates", lines: ["Python basics, Campus Lab"] },
];

export function FilesDemo() {
  const [picked, setPicked] = useState(0);
  const file = FILES[picked]!;
  return (
    <div className="reveal flex flex-col overflow-hidden rounded-[22px] bg-cream wide:flex-row">
      <div className="flex min-w-0 flex-col gap-4 px-14 py-18 web:px-22 web:py-26 wide:flex-[0.61]">
        <div className="px-12 pb-10 text-[15px] font-semibold">Developer profile</div>
        {FILES.map(({ name }, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={i === picked}
            onClick={() => setPicked(i)}
            className={`flex min-h-46 items-center gap-10 rounded-[10px] px-12 text-left font-code text-[14px] transition-colors duration-300 ${
              i === picked ? "bg-paper" : ""
            }`}
          >
            <FileIcon size={18} className="text-taupe" />
            {name}
          </button>
        ))}
      </div>
      <div className="flex min-h-330 min-w-0 flex-col gap-18 bg-paper p-20 web:min-h-400 web:px-32 web:py-26 wide:flex-1">
        <span className="font-code text-[15px] leading-44 font-medium">{file.name}</span>
        <div className="flex-1 font-code text-[13.5px] leading-[1.75] whitespace-pre-wrap web:text-[15px]">
          {`# ${file.title}\n\n${file.lines.map((line) => `- ${line}`).join("\n")}`}
        </div>
        <div className="flex items-center gap-10 border-t border-hairline pt-14 text-[15px]">
          <Check size={18} className="text-muted" />
          Approved by you before it is used
        </div>
      </div>
    </div>
  );
}
