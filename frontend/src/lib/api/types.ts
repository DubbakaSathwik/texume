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
  signIn(): Promise<void>;
  /** Finishes a sign-in that left the page. True when somebody just came back from it. */
  finishSignIn(): Promise<boolean>;
  signOut(): Promise<void>;
  /** The signed-in person's ID, or null */
  user(): Promise<string | null>;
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
  saveResume(id: string, tex: string, revision: number): Promise<Resume>;
  deleteResume(id: string): Promise<void>;
  undo(id: string, revision: number): Promise<Resume>;
  compile(id: string, version?: "current" | "last_working"): Promise<Pdf>;
  repair(id: string, revision: number): Promise<Repair>;
  checkFill(id: string, sections: Kind[]): Promise<Question[]>;
  fill(
    id: string,
    sections: Kind[],
    answers: Record<string, string>,
    revision: number,
  ): Promise<Resume>;
}
