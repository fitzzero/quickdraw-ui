// A browser test waits for the thing itself. A time that is long enough on most machines isn't on a busy one, and then a job is
// red although nothing is broken. So nobody writes one, and this says what to write in its place.
import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const HELPERS = "browser/waits.ts";
const INSTEAD = `A browser test guesses how long something takes. On a busy machine it takes longer, so say what the test waits for:
- a word, an element or a number: \`await expect(...)\`, or \`await expect.poll(...)\`
- a page or a board that has come to rest: \`quiet\` in ${HELPERS}
- a list that has come to a stop: \`stops\` in ${HELPERS}
- the next pictures: \`drawn\` in browser/talk.ts
- a wheel that the page has heard of: \`wheel\` in ${HELPERS}
Only when the test says that nothing happens, or that a hand rests for so long, it's \`nothingFor\` in ${HELPERS}.`;

it("no browser test guesses how long something takes", () => {
  const files = globSync("browser/**/*.ts").map((path) => path.replaceAll("\\", "/"));
  expect(files).toContain(HELPERS);
  const guesses = files
    .filter((path) => path !== HELPERS)
    .flatMap((path) =>
      readFileSync(path, "utf8")
        .split("\n")
        .flatMap((line, at) =>
          /waitForTimeout|timers\/promises/.test(line) ? [`${path}:${at + 1}`] : [],
        ),
    );
  expect(guesses, INSTEAD).toEqual([]);
});
