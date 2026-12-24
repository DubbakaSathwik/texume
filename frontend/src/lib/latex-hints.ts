/** Says in plain words what the most common LaTeX errors mean. */
const HINTS: [RegExp, string][] = [
  [/undefined control sequence/i, "A command here is misspelt or does not exist."],
  [/missing \$ inserted/i, "A symbol such as _ or ^ needs a \\ before it."],
  [/misplaced alignment tab/i, "Write \\& instead of &."],
  [/parameter character #/i, "Write \\# instead of #."],
  [/runaway argument|file ended while scanning|paragraph ended before/i, "A } is missing."],
  [/extra \}|too many \}/i, "There is one } too many."],
  [/missing \} inserted|missing \{ inserted/i, "A { or } is missing near here."],
  [/environment .* undefined/i, "The name after \\begin is misspelt or does not exist."],
  [/\\begin\{.*ended by/i, "A \\begin has no matching \\end."],
  [/no line here to end/i, "Remove the \\\\ here, or put text before it."],
  [/file .* not found/i, "This package or file is not available in Texume."],
  [/took too long/i, "Something repeats without end. Undo your last change."],
];

export const hint = (message: string) => HINTS.find(([error]) => error.test(message))?.[1] ?? "";
