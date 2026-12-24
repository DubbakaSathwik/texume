import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  arrange,
  joinFiles,
  readMargins,
  splitFiles,
  texSections,
  writeMargins,
} from "@/lib/tex-files";

const filled = readFileSync(new URL("filled.tex", import.meta.url), "utf8");
const two = String.raw`\documentclass{article}
\newcommand{\x}{\section{Not this}}
\begin{document}
\resumeheader{A}{B}{C}

\begin{resumecolumns}
\begin{resumesidebar}

\section{Tech stack}
\items{Go}

\section{Languages}
\items{Telugu}

\end{resumesidebar}
\begin{resumemain}

\section{R\&D \textbf{work}}
\point{One}

\section{Projects}
\begin{itemize}
\item Two
\end{itemize}

\section{Projects}
\point{Three}

\end{resumemain}
\end{resumecolumns}

\end{document}
`;

describe("section files", () => {
  it("gives each section its own file and joins them without any change", () => {
    const files = splitFiles(two);
    expect(files.map((f) => f.name)).toEqual([
      "main.tex",
      "tech-stack.tex",
      "languages.tex",
      "r-d-work.tex",
      "projects.tex",
      "projects-2.tex",
    ]);
    expect(files[0]!.text).toContain("\\input{projects.tex}");
    expect(files[4]!.text).toBe(
      "\\section{Projects}\n\\begin{itemize}\n\\item Two\n\\end{itemize}",
    );
    for (const tex of [two, filled, "no document", "", "\\begin{document}\n\\section{A}"])
      expect(joinFiles(splitFiles(tex)).tex).toBe(tex);
  });
  it("knows where each line came from", () => {
    const files = splitFiles(two);
    const { tex, places } = joinFiles(files);
    const line = tex.split("\n").indexOf("\\item Two");
    expect(places[line]).toEqual({ file: "projects.tex", line: 3 });
    expect(places[0]).toEqual({ file: "main.tex", line: 1 });
  });
  it("leaves the person's own \\input lines alone", () => {
    const tex = "\\input{glyphtounicode}\n\\input{other.tex}";
    expect(joinFiles([{ name: "main.tex", text: tex }]).tex).toBe(tex);
  });
});

describe("order of sections", () => {
  const titles = (tex: string) => texSections(tex).map((s) => s.title);
  it("moves and removes sections within their column", () => {
    expect(titles(two)).toEqual(["Tech stack", "Languages", "R&D work", "Projects", "Projects"]);
    const moved = arrange(two, [3, 1, 0, 2]);
    expect(titles(moved)).toEqual(["Languages", "Tech stack", "Projects", "R&D work"]);
    expect(moved).not.toContain("Three");
    expect(moved.indexOf("Tech stack")).toBeLessThan(moved.indexOf("\\end{resumesidebar}"));
    expect(arrange(two, [0, 1, 2, 3, 4])).toBe(two);
  });
});

describe("margins", () => {
  it("reads them in any unit", () => {
    expect(readMargins("\\usepackage[margin=18mm]{geometry}")).toEqual({
      top: 18,
      right: 18,
      bottom: 18,
      left: 18,
    });
    const mixed = "\\usepackage[a4paper, margin=1in,top=2cm]{geometry}";
    expect(readMargins(mixed)).toEqual({ top: 20, right: 25.4, bottom: 25.4, left: 25.4 });
  });
  it("writes them and keeps the other options", () => {
    const wanted = { top: 10, right: 12, bottom: 14, left: 16 };
    const start = "\\documentclass{article}\n";
    const end = "\\begin{document}\nx";
    for (const line of [
      "\\usepackage[a4paper,margin=1in]{geometry}\n",
      "\\usepackage{geometry}\n",
      "\\usepackage{geometry}\n\\geometry{a4paper, left=3cm}\n",
      "",
    ]) {
      const changed = writeMargins(start + line + end, wanted);
      expect(readMargins(changed)).toEqual(wanted);
      expect(changed.includes("a4paper")).toBe(line.includes("a4paper"));
      expect(changed.endsWith(end)).toBe(true);
    }
  });
  it("frees older banner resumes from their fixed margin", () => {
    const old = String.raw`\usepackage[margin=18mm]{geometry}
\vspace*{-\dimexpr18mm+\topskip\relax}\leftskip=18mm\rightskip=18mm plus 1fil`;
    const changed = writeMargins(old, { top: 10, right: 10, bottom: 10, left: 10 });
    expect(changed).not.toContain("18mm");
    expect(changed).toContain("\\topmargin");
  });
});
