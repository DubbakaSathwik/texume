/**
 * A stand-in for the backend that runs in the browser, so the screens can be used in Phase 2.
 * Sorting and filling give prepared answers. Phase 3 deletes this folder.
 *
 * Tests can set localStorage "texume-demo-fail" to {"<method>": {status, code, message}} to see
 * an error, and "texume-demo-delay" to the wait in milliseconds.
 */
import { ApiError, type Api, type Kind, type Me, type Resume, type Section } from "@/lib/api/types";
import templates from "./templates.json";

type Saved = {
  signedIn: boolean;
  profile: Me["profile"];
  left: number;
  sections: Section[];
  resumes: Resume[];
  own: { id: string; name: string }[];
};
type BuiltIn = keyof typeof templates;

const TITLES: Record<Kind, string> = {
  projects: "Projects",
  experience: "Experience",
  education: "Education",
  tech_stack: "Tech stack",
  certificates: "Certificates",
  interests: "Interests",
  hobbies: "Hobbies",
};
const KINDS = Object.keys(TITLES) as Kind[];

const SORTED: Partial<Record<Kind, string>> = {
  projects:
    "### Weather Desk | Live demo | 2026\n- Shows city forecasts from a public API\n- Saves favourite places for each user",
  experience: "### Web intern | Campus Lab\n- Built the event sign-up pages",
  tech_stack: "- Python\n- FastAPI\n- React\n- MongoDB",
};

const now = () => new Date().toISOString();
const start = (): Saved => ({
  signedIn: false,
  profile: null,
  left: 30,
  sections: KINDS.map((kind) => ({
    kind,
    title: TITLES[kind],
    file_name: `${kind.replace("_", "-")}.md`,
    active: null,
    pending: null,
    history: [],
    revision: 0,
  })),
  resumes: [],
  own: [],
});

const read = (): Saved => {
  const text = localStorage.getItem("texume-demo");
  return text ? (JSON.parse(text) as Saved) : start();
};

/** Runs one request: waits, fails if a test asked for that, and saves what changed. */
async function request<T>(name: string, work: (saved: Saved) => T, slow = false): Promise<T> {
  const delay = Number(localStorage.getItem("texume-demo-delay") ?? (slow ? 1800 : 250));
  await new Promise((done) => setTimeout(done, delay));
  const failures = JSON.parse(localStorage.getItem("texume-demo-fail") ?? "{}") as Record<
    string,
    { status: number; code: string; message: string; details?: Record<string, unknown> }
  >;
  const failure = failures[name];
  if (failure)
    throw new ApiError(failure.status, failure.code, failure.message, {}, failure.details);
  if (!navigator.onLine) throw new ApiError(0, "offline", "Offline");
  const saved = read();
  const result = work(saved);
  localStorage.setItem("texume-demo", JSON.stringify(saved));
  return structuredClone(result);
}

function section(saved: Saved, kind: Kind, revision: number): Section {
  const found = saved.sections.find((s) => s.kind === kind)!;
  if (found.revision !== revision) throw changed();
  found.revision++;
  return found;
}

function resume(saved: Saved, id: string, revision?: number): Resume {
  const found = saved.resumes.find((r) => r.id === id);
  if (!found) throw new ApiError(404, "not_found", "That resume was not found.");
  if (revision !== undefined) {
    if (found.revision !== revision) throw changed();
    found.revision++;
    found.updated_at = now();
  }
  return found;
}

const changed = () =>
  new ApiError(409, "changed_elsewhere", "This was changed in another tab. Reload to see it.");

const activate = (s: Section, text: string, source: string) => {
  if (s.active) s.history = [...s.history, s.active].slice(-10);
  const version = Math.max(0, ...s.history.map((v) => v.version)) + 1;
  s.active = { text, source, version, saved_at: now() };
};

const look = (id: string): BuiltIn => (id in templates ? (id as BuiltIn) : "classic");

const pdf = async (name: string) => {
  const response = await fetch(`/demo/${name}.pdf`);
  return response.blob();
};

/** Enough to show an error on the right line: the first unknown command or open brace. */
function firstError(tex: string) {
  const lines = tex.split("\n");
  const body = lines.findIndex((line) => line.includes("\\begin{document}"));
  const known = /^\\(begin|end|section|entry|point|items|resumeheader|textbf|href)\b/;
  for (let i = body; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\\[a-z]+/.test(line) && !known.test(line))
      return { line: i + 1, message: "Undefined control sequence" };
    const bare = line.replace(/\\[{}]/g, "");
    if (bare.split("{").length !== bare.split("}").length)
      return { line: i + 1, message: "Missing or extra brace" };
  }
  return null;
}

const missing = (saved: Saved, kind: Kind) =>
  !saved.sections.find((s) => s.kind === kind)?.active?.text.trim();

export const demoApi: Api = {
  signIn: () => request("signIn", (saved) => void (saved.signedIn = true)),
  signOut: () => request("signOut", (saved) => void (saved.signedIn = false)),
  me: () =>
    request("me", (saved) =>
      saved.signedIn
        ? {
            email: "asha@example.com",
            name: "Asha Rao",
            profile: saved.profile,
            ai_actions_left: saved.left,
            ai_actions_per_day: 30,
          }
        : null,
    ),
  saveProfile: (profile) => request("saveProfile", (saved) => (saved.profile = profile)),

  sections: () => request("sections", (saved) => saved.sections),
  sort: (text) =>
    request(
      "sort",
      (saved) => {
        if (text.trim().split(/\s+/).length < 5)
          throw new ApiError(422, "too_short", "Add a little more so AI can sort it.");
        saved.left--;
        const updated = saved.sections.filter((s) => SORTED[s.kind]);
        for (const s of updated) {
          s.pending = { text: SORTED[s.kind]!, flags: [], created_at: now() };
          s.revision++;
          if (s.kind === "projects" && s.active)
            s.pending.flags = [
              {
                kind: "not_in_your_text",
                section: "projects",
                text: "### Weather Desk | Live demo | 2026",
                values: ["2026"],
              },
            ];
        }
        return { updated, not_placed: [] };
      },
      true,
    ),
  saveSection: (kind, text, revision) =>
    request("saveSection", (saved) => {
      const s = section(saved, kind, revision);
      s.active = { text, source: "manual", version: s.active?.version ?? 1, saved_at: now() };
      return s;
    }),
  approve: (kind, revision, text) =>
    request("approve", (saved) => {
      const s = section(saved, kind, revision);
      activate(s, text ?? s.pending!.text, "ai");
      s.pending = null;
      return s;
    }),
  discard: (kind, revision) =>
    request("discard", (saved) => {
      const s = section(saved, kind, revision);
      s.pending = null;
      return s;
    }),
  restore: (kind, revision, version) =>
    request("restore", (saved) => {
      const s = section(saved, kind, revision);
      activate(s, s.history.find((v) => v.version === version)!.text, "manual");
      return s;
    }),

  templates: () =>
    request("templates", (saved) => [
      ...Object.entries(templates).map(([id, t]) => ({
        id,
        name: t.name,
        description: t.description,
        built_in: true,
        revision: 0,
      })),
      ...saved.own.map((t) => ({ ...t, description: "", built_in: false, revision: 1 })),
    ]),
  importTemplate: (_file, name) =>
    request(
      "importTemplate",
      (saved) => {
        saved.left--;
        const own = { id: crypto.randomUUID(), name };
        saved.own.push(own);
        return { ...own, description: "", built_in: false, revision: 1 };
      },
      true,
    ),
  previewTemplate: async (id) => {
    await request("previewTemplate", () => null);
    return pdf(`${look(id)}-filled`);
  },
  deleteTemplate: (id) =>
    request("deleteTemplate", (saved) => void (saved.own = saved.own.filter((t) => t.id !== id))),

  resumes: () =>
    request("resumes", (saved) =>
      [...saved.resumes].sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    ),
  createResume: (templateId) =>
    request("createResume", (saved) => {
      const own = saved.own.find((t) => t.id === templateId);
      const made: Resume = {
        id: crypto.randomUUID(),
        template_id: templateId,
        template_name: own?.name ?? templates[look(templateId)].name,
        compile_status: "never",
        created_at: now(),
        updated_at: now(),
        tex: templates[look(templateId)].empty,
        can_undo: false,
        has_working_version: false,
        flags: [],
        revision: 1,
      };
      saved.resumes.push(made);
      return made;
    }),
  resume: (id) => request("resume", (saved) => resume(saved, id)),
  saveResume: (id, tex, revision) =>
    request("saveResume", (saved) =>
      Object.assign(resume(saved, id, revision), { tex, compile_status: "never" }),
    ),
  deleteResume: (id) =>
    request(
      "deleteResume",
      (saved) => void (saved.resumes = saved.resumes.filter((r) => r.id !== id)),
    ),
  undo: (id, revision) =>
    request("undo", (saved) => {
      const r = resume(saved, id, revision);
      const other = r.tex.includes("\\section{") ? "empty" : "filled";
      return Object.assign(r, { tex: templates[look(r.template_id)][other] });
    }),
  compile: async (id, version = "current") => {
    const r = await request("compile", (saved) => {
      const found = resume(saved, id);
      const error = version === "current" ? firstError(found.tex) : null;
      if (error)
        throw new ApiError(
          422,
          "latex_error",
          "The document did not compile.",
          {},
          { errors: [error], has_working_version: found.has_working_version },
        );
      found.compile_status = "ok";
      found.has_working_version = true;
      return found;
    });
    const filled = r.tex.includes("\\section{") ? "filled" : "empty";
    return {
      blob: await pdf(`${look(r.template_id)}-${filled}`),
      pages: 1,
      revision: r.revision,
    };
  },
  repair: (id, revision) =>
    request(
      "repair",
      (saved) => {
        saved.left--;
        const r = resume(saved, id, revision);
        const error = firstError(r.tex);
        if (error)
          r.tex = r.tex
            .split("\n")
            .toSpliced(error.line - 1, 1)
            .join("\n");
        r.can_undo = true;
        return { resume: r, fixed: true, attempts: 1, errors: [] };
      },
      true,
    ),
  checkFill: (_id, kinds) =>
    request("checkFill", (saved) => {
      const asked = new Set<Kind>([...kinds, "certificates"]);
      const questions = [...asked]
        .filter((kind) => missing(saved, kind))
        .map((kind) => ({
          id: `section:${kind}`,
          section: kind,
          entry: "",
          prompt: `Any ${TITLES[kind].toLowerCase()} to add?`,
          hint: kind === "certificates" ? "Certificate and issuer" : TITLES[kind],
        }));
      const experience = saved.sections.find((s) => s.kind === "experience")?.active?.text ?? "";
      if (asked.has("experience") && /^### Web intern \| Campus Lab$/m.test(experience))
        questions.push({
          id: "date:experience:0",
          section: "experience",
          entry: "Web intern",
          prompt: "When was Web intern?",
          hint: "For example, June 2026 or 2024 to 2028",
        });
      return questions;
    }),
  fill: (id, kinds, answers, revision) =>
    request(
      "fill",
      (saved) => {
        const chosen = kinds.filter((k) => !missing(saved, k) || answers[`section:${k}`]?.trim());
        if (!chosen.length)
          throw new ApiError(
            422,
            "nothing_to_fill",
            "Those sections are empty. Add details first.",
          );
        const r = resume(saved, id, revision);
        const [head = "", ...parts] = templates[look(r.template_id)].filled.split("\\section{");
        const keep = parts
          .map((part) => part.replace("\\end{document}", "").trimEnd())
          .filter((part) => chosen.some((kind) => part.startsWith(`${TITLES[kind]}}`)));
        const certificates = answers["section:certificates"]?.trim();
        if (certificates)
          keep.push(`Certificates}\n\\items{${certificates.replace(/[&%$#_{}\\]/g, "")}}`);
        r.tex = [head, ...keep.map((part) => `\\section{${part}\n\n`), "\\end{document}\n"].join(
          "",
        );
        return Object.assign(r, { can_undo: true, compile_status: "never", flags: [] });
      },
      true,
    ),
};
