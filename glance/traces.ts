// What a program tells its model about the person and the machine it runs for. A small model
// sometimes repeats that in its answer. The answers get published, so none of it is ever saved.

/** Each with a pattern that finds all of it. */
export const TRACES: readonly (readonly [what: string, pattern: RegExp])[] = [
  ["a path of somebody's machine", /\/(?:home|Users|tmp|var|private)\/[\w-][^\s"'`<>]*/g],
  ["an id", /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f-]*/gi],
  ["an e-mail address", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi],
];

/** An answer without the context that a program puts around every prompt, and without its tags. */
export const withoutContext = (answer: string): string =>
  answer
    .replace(
      /<system-reminder>\s*As you answer the user's questions[\s\S]*?<\/system-reminder>[ \t]*\n?/g,
      "",
    )
    .replace(/^[ \t]*<\/?system-reminder>[ \t]*(?:\n|$)/gm, "");

/** An answer as it may be saved. */
export const clean = (answer: string): string =>
  TRACES.reduce(
    (text, [what, pattern]) => text.replace(pattern, `(${what})`),
    withoutContext(answer),
  );
