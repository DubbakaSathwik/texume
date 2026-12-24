/** Reads the visible lines back from LaTeX that Texume wrote, for the simple page picture. */

export type SheetSection = { title: string; lines: { text: string; date?: string }[] };

const NAMED: Record<string, string> = {
  textbackslash: "\\",
  textasciitilde: "~",
  textasciicircum: "^",
  textbar: "|",
  textless: "<",
  textgreater: ">",
  textquotedbl: '"',
};

export function plain(tex: string): string {
  return tex
    .replace(/\\(text[a-z]+)(\{\}|\s?)/g, (all, name: string) => NAMED[name] ?? all)
    .replace(/\\href\{[^{}]*\}/g, "")
    .replace(/\\([&%$#_{}])/g, "\u0000$1")
    .replace(/(?<!\u0000)[{}]/g, "")
    .replace(/\u0000/g, "")
    .replace(/~/g, " ")
    .trim();
}

/** The contents of each {group} that directly follows a command. */
function groups(line: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\") i++;
    else if (line[i] === "{" && depth++ === 0) start = i + 1;
    else if (line[i] === "}" && --depth === 0) {
      found.push(line.slice(start, i));
      if (line[i + 1] !== "{") break;
    }
  }
  return found;
}

export function sheetSections(tex: string): SheetSection[] {
  const sections: SheetSection[] = [];
  const body = tex.split("\\begin{document}")[1] ?? "";
  for (const line of body.split("\n")) {
    // An objective is a plain paragraph: {text\par}
    const paragraph = /^\{(.*)\\par\}$/.exec(line)?.[1];
    if (paragraph) sections.at(-1)?.lines.push({ text: plain(paragraph) });
    const command = /^\\(section|entry|point|items)\*?\{/.exec(line)?.[1];
    if (!command) continue;
    const [first = "", detail = "", date = ""] = groups(line).map(plain);
    if (command === "section") sections.push({ title: first, lines: [] });
    else
      sections
        .at(-1)
        ?.lines.push(
          command === "entry"
            ? { text: [first, detail].filter(Boolean).join(", "), date }
            : { text: first },
        );
  }
  return sections;
}
