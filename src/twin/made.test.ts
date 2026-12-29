import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { button, type Drawing, drawing, fill, type Filled, screen, text } from "#draw/index";
import { bones } from "#skin/bones";
import { inLight } from "#skin/skin";
import { MADE, VERSION } from "#twin/made";
import { write } from "#twin/write";

const nothing = (): void => undefined;
const drawn = (says: string): Filled =>
  fill(
    drawing({
      Home: screen({ Who: text, Save: button(says) }),
      Other: screen({ Who: text, Save: button(says) }),
    }),
    "Home",
    { Who: "Ada", Save: nothing },
  );
/** What a page says about who has made it. That stands on its own element, once. */
function madeIn(page: Filled, skin = bones): string {
  const { body } = write(page, skin);
  const [, mark = ""] = new RegExp(`^<main ${MADE}="([^"]+)" class="b0">`).exec(body) ?? [];
  expect(body.split(MADE)).toHaveLength(2);
  return mark;
}

it("says the version of this package, as npm has it", () => {
  // `bun run changes` writes both. Whoever writes another number by hand does it here and there.
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
  expect(VERSION).toBe(version);
  expect(madeIn(drawn("Save"))).toMatch(new RegExp(`^${VERSION}-[a-z0-9]+$`));
});

it("is the same for one page of one drawing, whatever is on it and however it looks", () => {
  const page = drawn("Save");
  const mark = madeIn(page);
  expect(madeIn(drawn("Save"))).toBe(mark);
  expect(madeIn({ ...page, values: { Who: "Ben", Save: null } })).toBe(mark);
  expect(madeIn(page, inLight(bones))).toBe(mark);
});

it("is another one when a word in the drawing is another one, and for another page", () => {
  const page = drawn("Save");
  const marks = [page, drawn("Save it"), drawn("Safe"), { ...page, screen: "Other" }].map((one) =>
    madeIn(one),
  );
  expect(new Set(marks).size).toBe(4);
});

it("leaves nothing of a drawing out", async () => {
  for (const file of readdirSync("drawings")) {
    const { default: found } = (await import(`../../drawings/${file.replace(".ts", "")}.ts`)) as {
      default: Drawing;
    };
    expect(JSON.parse(JSON.stringify(found)), file).toStrictEqual({ ...found });
  }
});
