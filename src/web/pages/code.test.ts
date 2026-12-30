import { expect, it } from "vitest";
import { codeOf, type Entry, isMissing } from "#web/pages/code";
import type { Loose } from "#web/pages/visit";

const page = { tab: "Soup" } as Loose;

it("asks for the code of a page once, and once more when it hasn't come", async () => {
  let [asked, isGone] = [0, true];
  const entry: Entry = async () => {
    asked += 1;
    if (isGone) {
      throw new TypeError("Importing a module script failed.");
    }
    return { default: page };
  };
  await expect(codeOf(entry)).rejects.toThrow("Importing");
  isGone = false;
  const [one, other] = [codeOf(entry), codeOf(entry)];
  expect(await Promise.all([one, other])).toEqual([page, page]);
  expect(asked).toBe(2);
  // Without a promise in between, the next page is there before a press is over.
  expect(codeOf(entry)).toBe(page);
  expect(codeOf(page)).toBe(page);
});
it("says what is wrong with a file that has no page, and doesn't take that for one that is gone", async () => {
  const entry = (async () => ({ week: page })) as unknown as Entry;
  const error = await Promise.resolve(codeOf(entry)).catch((why: unknown) => why);
  expect(String(error)).toContain("export default");
  expect(isMissing(error)).toBe(false);
});
it("knows a file that is gone by what browsers and bundlers say, and leaves a mistake alone", () => {
  const chunk = Object.assign(new Error("Loading chunk 5 failed."), { name: "ChunkLoadError" });
  const gone = [
    new TypeError("Failed to fetch dynamically imported module: https://a.test/dish-1a2b.js"),
    new TypeError("error loading dynamically imported module: https://a.test/dish-1a2b.js"),
    new TypeError("Importing a module script failed."),
    new TypeError(
      "'text/html' is not a valid JavaScript MIME type for module script 'https://a.test/dish-1a2b.js'.",
    ),
    chunk,
    new Error("Unable to preload CSS for /assets/dish-1a2b.css"),
  ];
  const mistakes = [
    new TypeError("Cannot read properties of undefined (reading 'name')"),
    new TypeError("Failed to fetch"),
    new SyntaxError("The requested module './dish.js' does not provide an export named 'Dish'"),
    new SyntaxError("Importing binding name 'Dish' is not found."),
    new Error("There is no important thing"),
  ];
  expect(gone.map(isMissing)).not.toContain(false);
  expect(mistakes.map(isMissing)).not.toContain(true);
});
