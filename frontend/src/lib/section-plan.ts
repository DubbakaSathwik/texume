import type { Kind, Level, Plan, Section } from "@/lib/api";

const ALL: Kind[] = [
  "objective",
  "projects",
  "experience",
  "education",
  "tech_stack",
  "achievements",
  "certificates",
  "activities",
  "languages",
  "interests",
  "hobbies",
];

/** What such a resume usually has, strongest first. */
export const USUAL: Record<Level, Kind[]> = {
  student: [
    "objective",
    "education",
    "tech_stack",
    "projects",
    "experience",
    "achievements",
    "certificates",
  ],
  experienced: ["objective", "experience", "projects", "tech_stack", "education", "certificates"],
};

const BASIC: Kind[] = ["projects", "experience", "education", "tech_stack", "certificates"];
const EXTRA: Kind[] = ["interests", "hobbies"];

/** Every section once: the given ones first, and an objective on top when it is not named. */
export function complete(order: Kind[]): Kind[] {
  const known = order.filter((kind) => ALL.includes(kind));
  const first: Kind[] = known.includes("objective") ? [] : ["objective"];
  return [...new Set([...first, ...known, ...ALL])];
}

export const filled = (section: Section) => Boolean(section.active?.text.trim());

export function startingPlan(plan: Plan | null, order: Kind[], sections: Section[]): Plan {
  if (plan) return { ...plan, order: complete(plan.order) };
  const own = sections.filter((s) => filled(s) && !EXTRA.includes(s.kind)).map((s) => s.kind);
  return { level: null, order: complete(order), chosen: [...new Set([...BASIC, ...own])] };
}

/** The usual sections for this person, and everything they have written that is worth showing. */
export function usualPlan(level: Level, sections: Section[]): Plan {
  const own = sections.filter((s) => filled(s) && !EXTRA.includes(s.kind)).map((s) => s.kind);
  return {
    level,
    order: complete(USUAL[level]),
    chosen: [...new Set([...USUAL[level], ...own])],
  };
}

export function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}
