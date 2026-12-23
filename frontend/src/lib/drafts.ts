/**
 * Keeps text that is not saved yet in this browser, so a closed tab does not lose it.
 * Drafts belong to one person. Signing out removes them, and so does somebody else signing in.
 */
const PREFIX = "texume-draft:";
let owner = "";

export type Draft = { text: string; revision: number };

/** The browser may refuse storage, for example when it is full. Saving online still works. */
function quietly<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}

const place = (key: string) => `${PREFIX}${owner}:${key}`;

/** Call when we know who is here, or with "" when nobody is. */
export function openDrafts(person: string) {
  owner = person;
  quietly(() => {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(PREFIX) && !(person && key.startsWith(place(""))))
        localStorage.removeItem(key);
  });
}

export const writeDraft = (key: string, draft: Draft) =>
  quietly(() => owner && localStorage.setItem(place(key), JSON.stringify(draft)));

export const clearDraft = (key: string) => quietly(() => localStorage.removeItem(place(key)));

/** The unsaved text, unless it is what the server already has. */
export function readDraft(key: string, saved: string): Draft | null {
  const draft = quietly(() => JSON.parse(localStorage.getItem(place(key)) ?? "null") as Draft);
  if (draft && draft.text !== saved) return draft;
  if (draft) clearDraft(key);
  return null;
}
