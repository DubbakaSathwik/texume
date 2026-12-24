import { remember, session, watchUser } from "./account";
import { json, pdf, request, wake } from "./http";
import type {
  Api,
  AtsReview,
  Question,
  Repair,
  Resume,
  ResumeSummary,
  Section,
  Template,
} from "./types";

const AI_WAIT = 300_000; // AI may think, answer badly, and be asked again
const id = encodeURIComponent;

export const client: Api = {
  signUp: async (email, password) =>
    remember(
      await json("/auth/sign-up", { method: "POST", json: { email, password }, open: true }),
    ),
  signIn: async (email, password) =>
    remember(
      await json("/auth/sign-in", { method: "POST", json: { email, password }, open: true }),
    ),
  signOut: async () => {
    // Nobody should wait for a sleeping server to sign out, so this browser forgets regardless.
    if (session())
      await Promise.race([
        request("/auth/sign-out", { method: "POST" }).catch(() => {}),
        new Promise((done) => setTimeout(done, 3000)),
      ]);
    remember(null);
  },
  user: () => session()?.user_id ?? null,
  watchUser,
  wake,

  me: async () => (session() ? json("/me") : null),
  saveProfile: (profile) => json("/profile", { method: "PUT", json: profile }),

  sections: () => json<Section[]>("/sections"),
  sort: (text) => json("/sections/sort", { method: "POST", json: { text }, wait: AI_WAIT }),
  saveSection: (kind, text, revision) =>
    json(`/sections/${kind}`, { method: "PUT", json: { text, revision } }),
  approve: (kind, revision, text) =>
    json(`/sections/${kind}/approve`, { method: "POST", json: { revision, text } }),
  discard: (kind, revision) =>
    json(`/sections/${kind}/discard`, { method: "POST", json: { revision } }),
  restore: (kind, revision, version) =>
    json(`/sections/${kind}/restore`, { method: "POST", json: { revision, version } }),

  templates: () => json<Template[]>("/templates"),
  importTemplate: (file, name) =>
    json(`/templates/import?name=${id(name)}`, { method: "POST", file, wait: AI_WAIT }),
  previewTemplate: async (template) =>
    (await pdf(`/templates/${id(template)}/preview`, "GET")).blob(),
  deleteTemplate: async (template) => {
    await request(`/templates/${id(template)}`, { method: "DELETE" });
  },

  resumes: async () => (await json<{ items: ResumeSummary[] }>("/resumes?size=50")).items,
  createResume: (template) =>
    json<Resume>("/resumes", { method: "POST", json: { template_id: template } }),
  resume: (resume) => json<Resume>(`/resumes/${id(resume)}`),
  saveResume: (resume, tex, revision, fromAi = false) =>
    json(`/resumes/${id(resume)}`, { method: "PUT", json: { tex, revision, from_ai: fromAi } }),
  deleteResume: async (resume) => {
    await request(`/resumes/${id(resume)}`, { method: "DELETE" });
  },
  undo: (resume, revision) =>
    json(`/resumes/${id(resume)}/undo`, { method: "POST", json: { revision } }),
  compile: async (resume, version = "current") => {
    const answer = await pdf(`/resumes/${id(resume)}/compile?version=${version}`, "POST");
    return {
      blob: await answer.blob(),
      pages: Number(answer.headers.get("X-Page-Count") ?? 1),
      revision: Number(answer.headers.get("X-Resume-Revision") ?? 0),
    };
  },
  repair: (resume, revision) =>
    json<Repair>(`/resumes/${id(resume)}/repair`, {
      method: "POST",
      json: { revision },
      wait: AI_WAIT,
    }),
  ask: (resume, message, earlier, revision) =>
    json(`/resumes/${id(resume)}/ask`, {
      method: "POST",
      json: { message, earlier, revision },
      wait: AI_WAIT,
    }),
  saveSections: async (resume, plan) => {
    await request(`/resumes/${id(resume)}/sections`, { method: "PUT", json: plan });
  },
  suggestSections: (resume, level) =>
    json(`/resumes/${id(resume)}/sections/suggest`, {
      method: "POST",
      json: { level },
      wait: AI_WAIT,
    }),
  draftObjective: (level) =>
    json("/sections/objective/draft", { method: "POST", json: { level }, wait: AI_WAIT }),
  lastReview: async (resume) =>
    (await json<{ review: AtsReview | null }>(`/resumes/${id(resume)}/review`)).review,
  review: (resume, asked) =>
    json(`/resumes/${id(resume)}/review`, { method: "POST", json: asked, wait: AI_WAIT }),
  versions: (resume, page) =>
    json(`/versions?page=${page}${resume ? `&resume=${id(resume)}` : ""}`),
  versionPdf: async (version) => (await pdf(`/versions/${id(version)}/compile`, "POST")).blob(),
  restoreVersion: (resume, version, revision) =>
    json(`/resumes/${id(resume)}/restore`, {
      method: "POST",
      json: { version_id: version, revision },
    }),
  draft: async (key) => (await json<{ text: string }>(`/drafts/${id(key)}`)).text,
  saveDraft: async (key, text) => {
    await request(`/drafts/${id(key)}`, { method: "PUT", json: { text } });
  },
  checkFill: async (resume, sections) =>
    (
      await json<{ questions: Question[] }>(`/resumes/${id(resume)}/fill/check`, {
        method: "POST",
        json: { sections },
      })
    ).questions,
  fill: (resume, sections, answers, revision) =>
    json(`/resumes/${id(resume)}/fill`, {
      method: "POST",
      json: { sections, answers, revision },
      wait: AI_WAIT,
    }),
};
