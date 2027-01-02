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
export const bar = ({ me, here: { path, from, wide, isDark, goingTo } }: Now<Shop>) => [me, path, from, wide, isDark satisfies boolean, goingTo];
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
it("keeps primitive choices, loads looks later, and asks each page with its own drawing how it wears a look", () => {
  const fine = `
import type { Skin } from "@fitzzero/quickdraw-ui/skin";
interface Rich {
  readonly look: "day" | "night" | undefined;
  readonly step: 1 | 2;
  readonly isFolded: boolean;
  readonly notes: readonly string[];
}
const lazyLook = async () => ({ default: bones });
const directLook = async () => bones;
const homeRich: Page<Rich> = { tab: "Home", show, skin: lazyLook };
const loseRich: Page<Rich> = { tab: "Lost", show };
export const richApp = pages(
  { "/": homeRich },
  {
    nowhere: loseRich,
    start: (): Rich => ({ look: undefined, step: 1, isFolded: false, notes: [] }),
    keeps: { look: ["day", "night"], step: [2], isFolded: [true, false] },
    skin: ({ look, here }) => (look === "night" || (!look && here.isDark) ? lazyLook : directLook),
  },
);
type Puts = (which: "home" | "lost") => Skin;
const puts: Puts = () => bones;
const homeMulti: Page<Rich, "/", Readonly<Record<never, never>>, Puts> = {
  tab: "Home",
  show,
  skin: (_now, put) => put("home"),
};
const loseMulti: Page<Rich, string, Readonly<Record<never, never>>, Puts> = {
  tab: "Lost",
  show,
  skin: (_now, put) => async () => put("lost"),
};
export const multiApp = pages(
  { "/": homeMulti },
  {
    nowhere: loseMulti,
    start: (): Rich => ({ look: undefined, step: 1, isFolded: false, notes: [] }),
    skin: ({ here }) => (here.isDark ? async () => ({ default: puts }) : puts),
  },
);`;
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
  [
    "keeping what is no word, number or boolean",
    `interface Bad { readonly list: readonly string[] }
const p: Page<Bad> = { tab: "", show };
pages({ "/": p }, { nowhere: p, skin: bones, start: (): Bad => ({ list: [] }), keeps: { list: [] } });`,
    "Type 'never[]' is not assignable to type 'undefined'",
  ],
  [
    "keeping a value that can't stand there",
    `interface Choices { readonly look?: "day" | "night" }
const p: Page<Choices> = { tab: "", show };
pages({ "/": p }, { nowhere: p, skin: bones, start: (): Choices => ({}), keeps: { look: ["evening"] } });`,
    `Type '"evening"' is not assignable to type '"day" | "night"'`,
  ],
  [
    "a page without skin when the app's look is for several drawings",
    `type Puts = { readonly home: typeof bones };
const bad: Page<Shop, "/", Readonly<Record<never, never>>, Puts> = { tab: "", show };`,
    "Property 'skin' is missing in type",
  ],
])("%s is red", (_, line, says) => {
  const [first = "", ...others] = check(line);
  expect(first).toContain(says);
  expect(others).toEqual([]);
});
