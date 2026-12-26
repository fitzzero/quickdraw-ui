import { expect, it } from "vitest";
import {
  box,
  button,
  column,
  drawing,
  field,
  picture,
  row,
  screen,
  text,
  toggle,
} from "#draw/index";
import { type Page, prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { colors, sizes } from "#twin/css";

const all = drawing({
  Home: screen({
    Head: row({ Name: text("Home").rest, Find: field("Find").rest, Dark: toggle("Dark") }),
    List: column.rest.scrolls({ Line: row.many({ Photo: picture, Go: button("Go") }) }),
    Strip: row.scrolls({ Card: column.many.wide(200)({ Space: box }) }),
    Note: column.over("Home").at("bottom")({ Ok: button("Ok") }),
  }),
});
const page: Page = prepare(all, "Home", bones);

/** Every declaration of a style sheet by its property. */
const properties = (sheet: string): readonly string[] =>
  [...sheet.matchAll(/[{;]([a-z-]+):/g)].map(([, name = ""]) => name);
/** What the first rule for a box says. */
function ruleFor(one: Page, name: string): string {
  const { id } = one.cells.find(({ box: { name: own } }) => own === name) ?? {};
  return sizes(one).match(new RegExp(`^\\.b${id}\\{(.*?)\\}`, "m"))?.[1] ?? "";
}
const COLORS = /^(color|background|box-shadow|outline-color|scrollbar-color|opacity)$/;

it("keeps sizes and colors apart, so nothing moves when the colors go", () => {
  expect(properties(colors(page)).filter((name) => !COLORS.test(name))).toEqual([]);
  // The reset is the only one here that may name a color.
  const own = sizes(page)
    .replaceAll(/^:where.*$/gm, "")
    .replaceAll(/^.*::backdrop.*$/gm, "");
  expect(properties(own).filter((name) => COLORS.test(name))).toEqual([]);
});

it("has no rule that makes a browser look at the whole page for each new row", () => {
  // `a ~ b` and `a + b` do that when both sides can be any element.
  expect(`${sizes(page)}${colors(page)}`).not.toMatch(/[~+][^{}]*\{/);
});

it("lets the browser follow the rule for sizes of a drawing", () => {
  const rule = (name: string): string => ruleFor(page, name);
  expect(rule("Home")).toMatch(/^position:absolute;inset:0;display:flex;flex-direction:column/);
  // Across, a box fills. Along, it's as big as its content.
  expect(rule("Head")).toContain("align-self:stretch;flex:none");
  expect(rule("List")).toContain("flex:1000000 1 0%;min-height:0");
  // What lies on top sits at its side, and is never higher than what it lies over.
  expect(rule("Note")).toContain("max-height:100%;flex:none;margin-top:auto");
});

it("scrolls the way the boxes follow each other", () => {
  const rules = sizes(page);
  expect(rules.match(/overflow:hidden auto/g)).toHaveLength(1);
  expect(rules.match(/overflow:auto hidden/g)).toHaveLength(1);
});

it("lets a whole page scroll", () => {
  const long = prepare(drawing({ Long: screen.scrolls({ Note: box }) }), "Long", bones);
  // The last one counts. With `relative`, the page would be as high as everything in it.
  const places = [...ruleFor(long, "Long").matchAll(/position:(\w+)/g)].map(([, place]) => place);
  expect(places.at(-1)).toBe("absolute");
});
