// The code on a page of the docs, for whoever compiles it or runs it.

/** What stands between two fences, with the word behind the first one. */
export const blocksIn = (page: string): readonly (readonly [language: string, code: string])[] =>
  [...page.matchAll(/^```(\w*)\n([\s\S]*?)^```$/gm)].map(([, language = "", code = ""]) => [
    language,
    code,
  ]);
/** All of its TypeScript, block by block. */
export const codeOn = (page: string): readonly string[] =>
  blocksIn(page).flatMap(([language, code]) => (language === "ts" ? code : []));

const isDrawing = (code: string): boolean => code.includes("export default drawing(");
/** What a page with a drawing of its own shows is a whole app: `drawing.ts`, and in `main.ts` all that comes after it. */
export function appOn(
  page: string,
): { readonly drawing: string; readonly main: string } | undefined {
  const [first, ...others] = codeOn(page);
  return first !== undefined && isDrawing(first) && others.length > 0 && !others.some(isDrawing)
    ? { drawing: first, main: others.join("\n") }
    : undefined;
}
/** All files that a page shows, each by its name. The line right above such a file begins with that. */
export const filesOn = (page: string): Readonly<Record<string, string>> =>
  Object.fromEntries(
    [...page.matchAll(/^`([\w./-]+)`.*:\n\n```\w+\n([\s\S]*?)^```$/gm)].map(
      ([, name = "", text = ""]) => [name, text],
    ),
  );
