// What the compiler says about the pages of an app. A good message breaks without anybody noticing, so each one stands here.
import { expect, it } from "vitest";
import { Compiler } from "../../../scripts/compiler";

const APP = `import { drawing, fill, screen } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { type Now, type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";
interface Shop { readonly me: string | undefined }
const Drawing = drawing({ Page: screen });
const show = () => fill(Drawing, "Page", {});
const all: Page<Shop, "/?find"> = { tab: "Dishes", show };
const dish: Page<Shop, "/dish/[id]", { name?: string }> = { tab: ({ id, name }) => name ?? id, show };
const nowhere: Page<Shop> = { tab: "Not found", show };
const more = { nowhere, skin: bones, start: (): Shop => ({ me: undefined }) };
export const app = pages({ "/?find": all, "/dish/[id]": dish }, more);
`;
const compiler = new Compiler("demo/only-in-this-test.ts", "tsconfig.json");
const check = (line: string): readonly string[] =>
  compiler.check(`${APP}${line}\n`).map(({ says }) => says);

it("knows the addresses, with their words, and what is on a page", () => {
  const fine = `
export const links = [app.to("/"), app.to("/", { find: "Soup" }), app.to("/dish/[id]", { id: 2 })];
export const go = () => app.go("/dish/[id]", { id: "2" });
export const later = pages({ "/dish/[id]": async () => ({ default: dish }) }, more);
export const bar = ({ me, here: { path, from, wide, goingTo } }: Now<Shop>) => [me, path, from, wide, goingTo];
export const guarded = pages({ "/": nowhere, "/in": nowhere }, { ...more, follow: () => void guarded.replace("/in") });
export const week: Page<Shop, "/week?at", { all: string[] }> = {
  tab: "Our week",
  start: ({ at }, before) => ({ all: before?.all ?? (at ? [at] : []) }),
  follow: (set, { me }) => (me ? () => set(() => ({ all: [], at: "2" })) : undefined),
  show: ({ me, all }, set, step) => (me && all ? (step(() => ({ at: "1" })), show()) : nowhere),
};`;
  expect(check(fine)).toEqual([]);
});
it("a page can say what it's about, as a sentence or with more, and by what is true on it", () => {
  const fine = `
import type { About } from "@fitzzero/quickdraw-ui/web/pages";
export const plain: Page<Shop> = { ...nowhere, about: "Who we are." };
export const whole: Page<Shop> = { ...nowhere, about: { says: "Who we are.", picture: "/us.png", isPrivate: true } };
export const soup: Page<Shop, "/dish/[id]", { name?: string }> = {
  tab: "Soup",
  show,
  about: ({ id, name, me }) => (name ? { says: name + id + me, is: { "@type": "Recipe", name, steps: [{ "@type": "HowToStep", text: "Cut" }, 2, null] } } : undefined),
};
interface Recipe { "@type": "Recipe"; name: string; author?: { "@type": "Person"; name: string } | undefined }
const recipe = { "@type": "Recipe", name: "Soup", author: { "@type": "Person", name: "Ada" } } as const satisfies Recipe;
export const facts: About = { is: [recipe, { "@type": ["Thing"], name: "Soup" }] };`;
  expect(check(fine)).toEqual([]);
});
const ADDRESSES = `parameter of type '"/" | "/dish/[id]"'`;
it.each([
  [
    "a page that isn't there",
    `app.to("/abuot");`,
    `Argument of type '"/abuot"' is not assignable to ${ADDRESSES}.`,
  ],
  ["a page without its id", `app.to("/dish/[id]");`, "Expected 2 arguments, but got 1."],
  [
    "a page with another word",
    `app.go("/dish/[id]", { name: 2 });`,
    "'name' does not exist in type",
  ],
  ["what this address can't ask", `app.to("/", { at: 2 });`, "'at' does not exist in type"],
  [
    "an app without a page for all else",
    `pages({ "/": nowhere }, { skin: bones });`,
    "Property 'nowhere' is missing in type",
  ],
  [
    "an app that doesn't say how what its pages share begins",
    `pages({ "/": nowhere }, { nowhere, skin: bones });`,
    "Property 'start' is missing in type",
  ],
  [
    "a page at an address without its words",
    `pages({ "/dish/[name]": dish }, more);`,
    `is not assignable to type 'Entry<Shop, "/dish/[name]">'`,
  ],
  [
    "a word that the pages share already",
    `pages({ "/of/[me]": nowhere }, more);`,
    String.raw`"\"me\" stands in this address, and in what all pages share"`,
  ],
  [
    "a page that needs what nobody gives it",
    `const a: Page<Shop, "/", { all: string[] }> = { tab: "", show };`,
    "is not assignable to type 'Page<Shop, \"/\", { all: string[]; }>'",
  ],
  [
    "a page with a name of its own for what all share",
    `let a: Page<Shop, "/", { me?: number }>;`,
    "does not satisfy the constraint",
  ],
  [
    "a page that says something about itself that nobody reads",
    `const a: Page<Shop> = { ...nowhere, about: { title: "Us" } };`,
    "'title' does not exist in type",
  ],
  [
    "a thing without its type",
    `const a: Page<Shop> = { ...nowhere, about: { is: { name: "Us" } } };`,
    "is not assignable to type 'Fact | readonly Fact[] | undefined'",
  ],
  [
    "a step to what isn't in the address",
    `const a: Page<Shop, "/?find"> = { tab: "", show: (_, _set, step) => { step(() => ({ at: "" })); return show(); } };`,
    "Type '{ at: string; }' has no properties in common",
  ],
])("%s is red", (_, line, says) => {
  const [first = "", ...others] = check(line);
  expect(first).toContain(says);
  expect(others).toEqual([]);
});
