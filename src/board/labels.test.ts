// The states of a box, as small words at its corner.
import { expect, it } from "vitest";
import { pageOf, widths } from "#board/fixture";
import {
  canWrap,
  labelOf,
  type Lettering,
  patchOf,
  readOn,
  signOf,
  statesOf,
  waysToSay,
  type Word,
} from "#board/labels";
import { cellAt, type Laid, numberOf, rectOf } from "#board/lay";
import { end } from "#board/rect";
import { bones } from "#skin/bones";

const lettering = (zoom = 1): Lettering => ({
  ...{ letters: { ...bones.words, ...bones.names }, zoom },
  wideOf: widths,
});
const wordsAt = ({ page, part }: Laid, path: string, zoom?: number): readonly Word[] =>
  statesOf(part, cellAt(page, numberOf(page, path)), lettering(zoom));
/** They stand beside each other, and the one that the box shows is in brackets. */
const says = (all: readonly Pick<Word, "words" | "isOn">[]): string =>
  all.map(({ words, isOn }) => (isOn ? `[${words}]` : words)).join(" ");
const list = (wide: number): Laid =>
  pageOf(`Page: screen, 390 x 844
  List: ${wide} wide, 300 high
    Row: 60 high, only in filled
    Gray: 60 high, only in loading
    Hint: text "None", only in empty
`);

it("shows them at the corner that is opposite to the name, on the same line", () => {
  const laid = list(300);
  const words = wordsAt(laid, "Page.List");
  expect(says(words)).toBe("[filled] loading empty");
  const { page, part } = laid;
  const [cell, box] = [cellAt(page, 1), rectOf(part, 1)];
  const name = labelOf(part, cell, lettering())?.rect;
  expect(new Set(words.map(({ rect }) => rect.y))).toEqual(new Set([name?.y]));
  // The corner itself is for the fold that says that there are remarks. So the patch of the last one ends before that.
  expect(words.map(({ rect }) => end(patchOf(rect), 0)).at(-1)).toBeCloseTo(end(box, 0) - 18);
  // They are always as far apart, and there is room for the patch behind each of them.
  const rects = words.map(({ rect }) => rect);
  const apart = rects.slice(1).map((rect, k) => rect.x - end(rects[k] ?? rect, 0));
  expect(apart).toEqual([10, 10]);
  const patches = [...(name ? [name] : []), ...rects.map(patchOf)];
  for (const [k, patch] of patches.slice(1).entries()) {
    expect(patch.x).toBeGreaterThan(end(patches[k] ?? patch, 0));
  }
  // A "p" goes below its line, and the patch below that.
  expect(end(patchOf(rects[0] ?? box), 1) - end(rects[0] ?? box, 1)).toBeGreaterThanOrEqual(3);
});

it("says less where there is less room, and nothing where nobody could read it", () => {
  const seen: string[] = [];
  for (let wide = 300; wide > 20; wide -= 2) {
    const laid = list(wide);
    const words = wordsAt(laid, "Page.List");
    const own = says(words);
    if (own !== seen.at(-1)) {
      seen.push(own);
    }
    const { x } = rectOf(laid.part, 1);
    expect(words[0]?.rect.x ?? x).toBeGreaterThanOrEqual(x);
  }
  expect(seen).toEqual(["[filled] loading empty", "[filled] 1/3", "[1/3]", ""]);
  expect([1, 0.7, 0.5, 0.2].map((zoom) => wordsAt(list(300), "Page.List", zoom).length)).toEqual([
    3, 3, 0, 0,
  ]);
});

it("shows the next one with a press on the short form, and what is always there after the last", () => {
  const given = { is: "loading", states: ["loading", "empty"], canBeNone: true };
  const turns = (is: string | undefined, way: number): readonly (string | undefined)[] =>
    (waysToSay({ ...given, is })[way] ?? []).flatMap(({ turn }) => (turn ? [turn.to] : []));
  // Another press on the one that is shown lets go of it.
  expect(turns("loading", 0)).toEqual([undefined, "empty"]);
  expect(turns(undefined, 0)).toEqual(["loading", "empty"]);
  expect([undefined, "loading", "empty"].map((is) => turns(is, 2))).toEqual([
    ["loading"],
    ["empty"],
    [undefined],
  ]);
  expect(
    says(waysToSay({ ...given, is: undefined })[1]?.map((one) => ({ isOn: false, ...one })) ?? []),
  ).toBe("2 states");
  // Without anything that is always there, one of them always shows.
  const [all = [], , short = []] = waysToSay({ ...given, is: "empty", canBeNone: false });
  expect([all.at(-1)?.turn, short[0]?.turn]).toEqual([
    // A press on that one does nothing.
    { to: "empty", isShown: true },
    { to: "loading" },
  ]);
});

it("leaves the corner to a box in it that has the same one", () => {
  // Nobody has drawn the column. So it has no edge, and its corner is that of the list.
  const laid = pageOf(`Page: screen, 390 x 844
  Column: column, rest
    List: rest
      Row: 60 high, only in filled
      Hint: text "None", only in empty
    Bar: 60 high, only in signed in
`);
  const [outer, inner] = ["Page.Column", "Page.Column.List"].map((path) => wordsAt(laid, path));
  expect([outer, inner].map((all) => says(all ?? []))).toEqual(["signed in", "[filled] empty"]);
  const [last, first] = [outer?.at(-1)?.rect, inner?.[0]?.rect];
  expect(last?.y).toBe(first?.y);
  expect((first?.x ?? 0) - (last ? end(last, 0) : 0)).toBeGreaterThanOrEqual(8);
});

it("shows a sign at a part that is used again, and what is in there can't be pressed", () => {
  const laid = pageOf(`Phone: screen, 390 x 844
  List: same as Page.List, rest
Page: screen, 390 x 844
  List: rest
    Chats: rest
      Row: 60 high, only in filled
      Hint: text "None", only in empty
    Foot: 40 high, only in signed in
`);
  const { page, part } = laid;
  const cell = cellAt(page, numberOf(page, "Phone.List"));
  expect(wordsAt(laid, "Phone.List")).toEqual([]);
  const [sign, box] = [signOf(part, cell, lettering()), rectOf(part, cell.at)];
  expect(sign && [end(box, 0) - end(sign, 0), box.y - sign.y]).toEqual([18, sign && sign.high / 2]);
  const chats = page.cells.findIndex(({ box: { name } }) => name === "Chats");
  const words = statesOf(part, cellAt(page, chats), lettering());
  expect(says(words)).toBe("[filled] empty");
  expect(words.some(({ turn }) => turn)).toBe(false);
});

it("shows the lines of a field for many from its first one on, and no more than fit", () => {
  const words = "One two three four five six seven eight nine ten eleven twelve";
  const laid = pageOf(`Page: screen, 390 x 844
  Name: field "${words}", 120 wide
  Grows: field "${words}", 120 wide, up to 5 lines
  Long: field "${words}", 120 wide, 6 lines
  Low: field "${words}", 120 wide, 2 lines
  Text: text "${words}", 120 wide, 200 high
`);
  const { page, part, means } = laid;
  const read = (name: string): readonly number[] => {
    const cell = cellAt(page, numberOf(page, `Page.${name}`));
    const { y } = rectOf(part, cell.at);
    const lines = means.ruler.linesOf(part, cell.at);
    return readOn(part, cell, lines).map((line) => line.y - y);
  };
  expect(read("Name")).toEqual([11]);
  // It has one line until somebody writes more.
  expect(read("Grows")).toEqual([11]);
  // Below the last of its lines, one still sees a bit of the next one.
  expect(read("Long")).toEqual([11, 33, 55, 77, 99, 121, 143]);
  expect(read("Low")).toEqual([11, 33, 55]);
  // Any other words stand in the middle of their box.
  expect(read("Text")[0]).toBeGreaterThan(40);
  const wraps = page.cells.slice(1).map((cell) => canWrap(cell));
  expect(wraps).toEqual([false, false, true, true, true]);
});
