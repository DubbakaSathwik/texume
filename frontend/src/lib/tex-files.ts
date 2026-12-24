/**
 * Works on the LaTeX text without AI: section files, order of sections and page margins.
 * A resume is always stored as one document. The files are only a way to look at it.
 */

type Block = { title: string; start: number; end: number; column: number };

const SECTION = /^[ \t]*\\section\*?\s*\{/;
const EDGE =
  /^[ \t]*\\(?:(?:begin|end)\{(?:document|resumecolumns|resumesidebar|resumemain)\}|switchcolumn)/;

/** The text inside the first braces of a line, without its commands. */
function titleOf(line: string): string {
  let depth = 0;
  const from = line.indexOf("{");
  let to = line.length;
  for (let i = from; i < line.length; i++) {
    if (line[i] === "\\") i++;
    else if (line[i] === "{") depth++;
    else if (line[i] === "}" && --depth === 0) {
      to = i;
      break;
    }
  }
  const inside = line.slice(from + 1, to);
  return (
    inside
      .replace(/\\[a-zA-Z]+\*?/g, "")
      .replace(/\\(.)/g, "$1")
      .replace(/[{}]/g, "")
      .trim() || "Section"
  );
}

/** Where each section stands, as line numbers from 0. Blank lines after it are not part of it. */
function findBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  const body = lines.findIndex((line) => /^[ \t]*\\begin\{document\}/.test(line));
  if (body < 0) return blocks;
  let open: Block | null = null;
  let column = 0;
  const close = (at: number) => {
    if (!open) return;
    let end = at;
    while (end > open.start + 1 && !lines[end - 1]!.trim()) end--;
    blocks.push({ ...open, end });
    open = null;
  };
  for (let i = body; i < lines.length; i++) {
    const line = lines[i]!;
    if (SECTION.test(line)) {
      close(i);
      open = { title: titleOf(line), start: i, end: i, column };
    } else if (EDGE.test(line)) {
      close(i);
      column++;
      if (/\\end\{document\}/.test(line)) break;
    }
  }
  close(lines.length);
  return blocks;
}

export type TexFile = { name: string; text: string };

export const MAIN = "main.tex";
const INPUT = /^[ \t]*\\input\{([^{}]+\.tex)\}[ \t]*$/;

/** main.tex and one file for each section. main.tex names them with \input lines. */
export function splitFiles(tex: string): TexFile[] {
  const lines = tex.split("\n");
  const used = new Set([MAIN]);
  const files: TexFile[] = [];
  const main: string[] = [];
  let at = 0;
  for (const block of findBlocks(lines)) {
    const base =
      block.title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-+|-+$/g, "") || "section";
    let name = `${base}.tex`;
    for (let n = 2; used.has(name); n++) name = `${base}-${n}.tex`;
    used.add(name);
    main.push(...lines.slice(at, block.start), `\\input{${name}}`);
    files.push({ name, text: lines.slice(block.start, block.end).join("\n") });
    at = block.end;
  }
  main.push(...lines.slice(at));
  return [{ name: MAIN, text: main.join("\n") }, ...files];
}

export type Place = { file: string; line: number };

/** The one document again, and where each of its lines came from. */
export function joinFiles(files: TexFile[]): { tex: string; places: Place[] } {
  const parts = new Map(files.map((file) => [file.name, file.text]));
  const lines: string[] = [];
  const places: Place[] = [];
  const main = parts.get(MAIN) ?? "";
  parts.delete(MAIN);
  main.split("\n").forEach((line, i) => {
    const name = INPUT.exec(line)?.[1];
    const text = name === undefined ? undefined : parts.get(name);
    if (name === undefined || text === undefined) {
      lines.push(line);
      places.push({ file: MAIN, line: i + 1 });
      return;
    }
    text.split("\n").forEach((part, j) => {
      lines.push(part);
      places.push({ file: name, line: j + 1 });
    });
  });
  return { tex: lines.join("\n"), places };
}

export type TexSection = { id: number; title: string; column: number };

export const texSections = (tex: string): TexSection[] =>
  findBlocks(tex.split("\n")).map(({ title, column }, id) => ({ id, title, column }));

/** Puts the sections in the given order. Those that are not named are taken out. */
export function arrange(tex: string, ids: number[]): string {
  const lines = tex.split("\n");
  const blocks = findBlocks(lines);
  const queues = new Map<number, number[]>();
  for (const id of ids) {
    const column = blocks[id]?.column;
    if (column === undefined) continue;
    queues.set(column, [...(queues.get(column) ?? []), id]);
  }
  const result: string[] = [];
  let at = 0;
  for (const block of blocks) {
    const id = queues.get(block.column)?.shift();
    result.push(...lines.slice(at, block.start));
    at = block.end;
    if (id !== undefined) result.push(...lines.slice(blocks[id]!.start, blocks[id]!.end));
    else while (at < lines.length && !lines[at]!.trim()) at++; // no double gap where it stood
  }
  result.push(...lines.slice(at));
  return result.join("\n");
}

export type Margins = { top: number; right: number; bottom: number; left: number };

const GEOMETRY = /^([ \t]*)(\\usepackage(?:\[([^\]]*)\])?\{geometry\}|\\geometry\{([^{}]*)\})/gm;
const MM: Record<string, number> = { mm: 1, cm: 10, in: 25.4, pt: 0.3515 };
const SIDES: Record<string, (keyof Margins)[]> = {
  margin: ["top", "right", "bottom", "left"],
  hmargin: ["left", "right"],
  vmargin: ["top", "bottom"],
  top: ["top"],
  tmargin: ["top"],
  bottom: ["bottom"],
  bmargin: ["bottom"],
  left: ["left"],
  lmargin: ["left"],
  inner: ["left"],
  right: ["right"],
  rmargin: ["right"],
  outer: ["right"],
};

const preambleOf = (tex: string) => {
  const end = tex.search(/^[ \t]*\\begin\{document\}/m);
  return end < 0 ? tex : tex.slice(0, end);
};

const geometry = (tex: string) =>
  [...preambleOf(tex).matchAll(GEOMETRY)].map((match) => ({
    match,
    options: (match[3] ?? match[4] ?? "")
      .split(",")
      .map((option) => option.trim())
      .filter(Boolean),
  }));

/** The page margins in millimetres. LaTeX's own when the document does not say. */
export function readMargins(tex: string): Margins {
  const found: Margins = { top: 40, right: 44, bottom: 53, left: 44 };
  for (const { options } of geometry(tex))
    for (const option of options) {
      const [, name = "", size = "", unit = ""] =
        /^(\w+)\s*=\s*([\d.]+)\s*(mm|cm|in|pt)$/.exec(option) ?? [];
      for (const side of SIDES[name] ?? [])
        found[side] = Math.round(Number(size) * MM[unit]! * 10) / 10;
    }
  return found;
}

/** Resumes made with the first Banner template had 18 mm written into the band. */
const OLD_BANNER: [string, string][] = [
  [
    String.raw`\vspace*{-\dimexpr18mm+\topskip\relax}`,
    String.raw`\vspace*{-\dimexpr1in+\topmargin+\headheight+\headsep+\topskip\relax}`,
  ],
  [
    String.raw`\noindent\makebox[\textwidth][c]{\colorbox{band}`,
    String.raw`\noindent\hspace*{-\dimexpr1in+\oddsidemargin\relax}\makebox[0pt][l]{\colorbox{band}`,
  ],
  [
    String.raw`\leftskip=18mm\rightskip=18mm plus 1fil`,
    String.raw`\leftskip=\dimexpr1in+\oddsidemargin\relax
      \rightskip=\dimexpr\paperwidth-\textwidth-1in-\oddsidemargin\relax plus 1fil`,
  ],
];

export function writeMargins(old: string, margins: Margins): string {
  let tex = old;
  for (const [fixed, following] of OLD_BANNER) tex = tex.replace(fixed, () => following);
  const sides = (["top", "right", "bottom", "left"] as const)
    .map((side) => `${side}=${margins[side]}mm`)
    .join(",");
  const lines = geometry(tex);
  const last = lines.at(-1);
  if (!last) {
    const line = `\\usepackage[${sides}]{geometry}`;
    return tex.replace(/^([ \t]*\\documentclass[^\n]*)$/m, (all) => `${all}\n${line}`);
  }
  const { match, options } = last; // the last one wins in LaTeX too
  const others = options.filter((option) => !(/^\w+/.exec(option)![0] in SIDES));
  const all = [...others, sides].join(",");
  const next = match[2]!.startsWith("\\geometry")
    ? `\\geometry{${all}}`
    : `\\usepackage[${all}]{geometry}`;
  const start = match.index + match[1]!.length;
  return tex.slice(0, start) + next + tex.slice(start + match[2]!.length);
}
