import type { components } from "./schema";

type Schema = components["schemas"];

export type Kind = Schema["Kind"];
export type Me = Schema["MeOut"];
export type Profile = Schema["ProfileOut"];
export type Flag = Required<Schema["Flag"]>;
export type Version = Schema["VersionOut"];
export type Question = Required<Schema["Question"]>;
export type Template = Required<Schema["TemplateOut"]>;
export type ResumeSummary = Schema["ResumeSummary"];
export type Resume = Omit<Schema["ResumeOut"], "flags"> & { flags: Flag[] };
export type Section = Omit<Required<Schema["SectionOut"]>, "pending"> & {
  pending: { text: string; flags: Flag[]; created_at: string } | null;
};
export type LatexError = { line: number | null; message: string };
export type Pdf = { blob: Blob; pages: number; revision: number };
export type Repair = { resume: Resume; fixed: boolean; attempts: number; errors: LatexError[] };

export type Level = Schema["LevelIn"]["level"] & string;
export type Plan = Schema["SectionPlan"];
export type Suggestion = Required<Schema["Suggestion"]>;
export type Turn = Schema["Turn"];
export type Ask = Omit<Schema["AskOut"], "flags"> & { flags: Flag[] };

export type AtsReview = Schema["ReviewOut"];
export type ResumeVersion = Schema["VersionSummary"];

export class ApiError extends Error {
  constructor(
    /** 0 means that no answer came back. */
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** Every request the screens can make. Names and shapes follow the backend's API. */
export interface Api {
  signUp(email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** The signed-in person's ID, or null */
  user(): string | null;
  /** Also hears about signing in or out in another tab */
  watchUser(changed: (id: string | null) => void): () => void;
  /** Starts a sleeping server early */
  wake(): Promise<void>;
  /** null when nobody is signed in */
  me(): Promise<Me | null>;
  saveProfile(profile: Profile): Promise<Profile>;

  sections(): Promise<Section[]>;
  sort(text: string): Promise<{ updated: Section[]; not_placed: string[] }>;
  saveSection(kind: Kind, text: string, revision: number): Promise<Section>;
  approve(kind: Kind, revision: number, text?: string): Promise<Section>;
  discard(kind: Kind, revision: number): Promise<Section>;
  restore(kind: Kind, revision: number, version: number): Promise<Section>;

  templates(): Promise<Template[]>;
  importTemplate(file: File, name: string): Promise<Template>;
  previewTemplate(id: string): Promise<Blob>;
  deleteTemplate(id: string): Promise<void>;

  resumes(): Promise<ResumeSummary[]>;
  createResume(templateId: string): Promise<Resume>;
  resume(id: string): Promise<Resume>;
  /** `fromAi` keeps the text from before, for "Undo last change" */
  saveResume(id: string, tex: string, revision: number, fromAi?: boolean): Promise<Resume>;
  deleteResume(id: string): Promise<void>;
  undo(id: string, revision: number): Promise<Resume>;
  compile(id: string, version?: "current" | "last_working"): Promise<Pdf>;
  repair(id: string, revision: number): Promise<Repair>;
  /** Answers, and may propose a change. Saves nothing. */
  ask(id: string, message: string, earlier: Turn[], revision: number): Promise<Ask>;
  /** Remembers which sections, in which order. Does not change the document. */
  saveSections(id: string, plan: Plan): Promise<void>;
  suggestSections(id: string, level: Level | null): Promise<Suggestion>;
  /** An objective written from the other sections. Saves nothing. */
  draftObjective(level: Level | null): Promise<{ text: string; flags: Flag[] }>;
  lastReview(id: string): Promise<AtsReview | null>;
  /** Three separate AI reviews, and one of them together */
  review(id: string, asked: Schema["ReviewIn"]): Promise<AtsReview>;
  /** Earlier versions, newest first. Without a resume: of all of them */
  versions(
    resume: string | null,
    page: number,
  ): Promise<{ items: ResumeVersion[]; has_more: boolean }>;
  versionPdf(id: string): Promise<Blob>;
  restoreVersion(resume: string, version: string, revision: number): Promise<Resume>;
  /** Unfinished work, or "" */
  draft(key: string): Promise<string>;
  saveDraft(key: string, text: string): Promise<void>;
  checkFill(id: string, sections: Kind[]): Promise<Question[]>;
  fill(
    id: string,
    sections: Kind[],
    answers: Record<string, string>,
    revision: number,
  ): Promise<Resume>;
}
