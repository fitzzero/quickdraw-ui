// What garden/README.md and docs/looks.md tell somebody who writes a look. They may know nothing else, so all of it has to
// be true.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { writeText } from "#bones/text";
import type { LookPaper, OwnLook, TouchLook, WholeLook } from "#skin/skin";
import YourChats from "../../drawings/your-chats";
import { Compiler } from "../../scripts/compiler";

const PAGE = readFileSync("garden/README.md", "utf8");
const WORDS_PAGE = readFileSync("docs/looks.md", "utf8");

it("shows the boxes as they're drawn", () => {
  // An arrow is nothing that one could see.
  const boxes = writeText({ ...YourChats, arrows: [] }).trimEnd();
  expect(PAGE).toContain(`\`\`\`\n${boxes}\n\`\`\``);
});

it("shows a whole look that the compiler takes, and what it's made of", () => {
  const all = [...PAGE.matchAll(/```ts\n(.*?)```/gs)].map(([, code = ""]) => code);
  expect(all[0]).toContain("export default dress(YourChats, {");
  const compiler = new Compiler("garden/only-in-this-test.ts");
  expect(all.flatMap((code) => compiler.check(code))).toEqual([]);
});

/** Whoever adds a word also writes it on the page. */
type Word = keyof OwnLook | keyof LookPaper | keyof TouchLook | keyof WholeLook;
const WORDS: Readonly<Record<Word, true>> = {
  ...{ name: true, words: true, fonts: true, names: true, behind: true, paper: true, dark: true },
  ...{
    kinds: true,
    many: true,
    placed: true,
    low: true,
    inOver: true,
    over: true,
    options: true,
    boxes: true,
  },
  ...{ ink: true, hint: true, ring: true, mark: true, shade: true, shadow: true, depths: true },
  ...{ pad: true, gap: true, apart: true, wide: true, high: true, marks: true },
  ...{ round: true, line: true, middle: true, moves: true },
  ...{ crossed: true, fill: true, edge: true, glow: true, light: true, ms: true },
  ...{ hover: true, press: true, on: true, off: true, wrong: true },
  ...{ thick: true, rises: true, leans: true, turned: true },
  ...{ things: true, order: true, sum: true, alarm: true },
};
it("has every word that a look can say", () => {
  const missing = Object.keys(WORDS).filter((word) => !new RegExp(`\`${word}\\b`).test(WORDS_PAGE));
  expect(missing).toEqual([]);
});
