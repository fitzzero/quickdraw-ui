import { expect, it } from "vitest";
import { anyBoard, type Board, written } from "#board/boards";
import { widths } from "#board/fixture";
import { Headings } from "#board/heading";
import { common, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import type { Given } from "#board/states";
import { onPane, type Pane } from "#board/view";
import { type Around, TAB, type Title, titleLetters, titlesOn } from "#web/board/titles";

const PANE: Pane = { wide: 1600, high: 1000, top: 46, bottom: 78, side: 24 };
const LETTERS = titleLetters({ font: "", size: 15, weight: 400, line: 22 });
const wideOf = (text: string): number => widths(text, LETTERS);

interface Shown {
  readonly name: string;
  readonly titles: readonly Title[];
}
const partOf = ({ wide, high }: Pick<Rect, "wide" | "high">, isThere = true, states?: Given) => ({
  ...{ w: [wide], h: [high], isThere: [isThere], given: states ? [states] : [] },
});
/** What stands above all pages, from so far away, and all that is around it in the window. */
function look(
  { pages, words }: Board,
  zoom: number,
  topsOf: (name: string) => readonly string[] = () => [],
  states?: Given,
  looks: Around["library"] = undefined,
): { readonly shown: readonly Shown[]; readonly around: readonly Rect[] } {
  const headings = new Headings(words, pages);
  const [x, y] = [PANE.wide / 2 / zoom - 1000, PANE.high / 2 / zoom - 1000];
  const view = { x, y, zoom };
  const all = pages.map((one) => ({
    ...{ name: one.name, at: [one.x, one.y] as const, tops: topsOf(one.name) },
    glide: { part: partOf(one, true, states), goal: { part: partOf(one) } },
  }));
  const board: Around = {
    view,
    pane: PANE,
    sheets: { all },
    sentences: { from: (at) => headings.at(at) },
    library: looks,
  };
  const inWindow = ({ x: left, y: top, wide, high }: Rect): Rect => {
    const [toX, toY] = onPane(view, PANE, [left, top]);
    return { x: toX, y: toY, wide: wide * zoom, high: high * zoom };
  };
  const titles = titlesOn(board, wideOf);
  return {
    shown: all.map(({ name }, k) => ({ name, titles: titles[k] ?? [] })),
    around: [...pages, ...headings.at(zoom).map(({ rect }) => rect)].map(inWindow),
  };
}
/** The name of a page is only its words. That of what lies on top has an edge around it. */
const boxOf = ({ rect }: Title, k: number): Rect => {
  const by = k === 0 ? 0 : TAB;
  return { ...rect, x: rect.x - by, wide: rect.wide + by * 2 };
};
/** By more than a line has room above its letters. */
const isOn = (one: Rect, two: Rect): boolean => common(one, two) > one.wide * 1;

it("lies on nothing, on 400 boards from 25 zooms each, and comes before the tabs", () => {
  const dice = new Dice(41);
  const wrong: unknown[] = [];
  let [names, tabs, cut] = [0, 0, 0];
  for (let k = 0; k < 400; k++) {
    const board = anyBoard(dice);
    const topsOf = (name: string): readonly string[] =>
      ["Ask", "One feature", "Not signed in"]
        .slice(0, name.length % 4)
        .map((top) => `${name}.${top}`);
    for (let zoom = 1; zoom > 0.02; zoom *= 0.855) {
      const { shown, around } = look(board, zoom, topsOf);
      const boxes = shown.map(({ titles }) => titles.map(boxOf));
      for (const [l, { name, titles }] of shown.entries()) {
        const others = [...around, ...boxes.filter((_, m) => m !== l).flat()];
        const [own, ...tops] = titles;
        const isCovered = (boxes[l] ?? []).some((box) => others.some((other) => isOn(box, other)));
        const isLate = own?.words !== name && tops.length > 0;
        const isWide = titles.some(({ words, rect }) => wideOf(words) > rect.wide + 0.01);
        if (isCovered || isLate || isWide) {
          wrong.push({ zoom, name, titles, isCovered, isLate, isWide });
        }
        names += own ? 1 : 0;
        tabs += tops.length;
        cut += own && own.words !== name ? 1 : 0;
      }
    }
  }
  expect(wrong).toEqual([]);
  expect(Math.min(names / 40, tabs / 10, cut)).toBeGreaterThan(400);
});

const page = (name: string, x: number, y: number, wide = 1280, high = 800) => ({
  ...{ name, x, y, wide, high },
});
const saysOf = (shown: readonly Shown[]): readonly (readonly string[])[] =>
  shown.map(({ titles }) => titles.map(({ words }) => words));

it("reads a name to its end where there is room beside the page", () => {
  const row = [page("Landing", 0, 0), page("Landing phone", 1340, 0, 390, 844)];
  // Up to the end of the board there is room for all of it, although the page is only half as wide.
  expect(saysOf(look({ pages: row, words: [] }, 0.139).shown)).toEqual([
    ["Landing"],
    ["Landing phone"],
  ]);
  // With another page behind it, it goes up to that one.
  const pages = [...row, page("Sign in", 1950, 0)];
  const { shown } = look({ pages, words: [] }, 0.139);
  expect(saysOf(shown)[1]).toEqual(["Landing p…"]);
  const [, phone, next] = shown.map(({ titles }) => titles[0]?.rect);
  expect((next?.x ?? 0) - (phone?.x ?? 0) - (phone?.wide ?? 0)).toBeGreaterThanOrEqual(8);
});

it("leaves the room of a name that nobody could read to the one before it", () => {
  // As on a phone with a whole row in sight. The narrow pages have 17 pixels for their names, and nobody could read
  // anything there. Only behind the last one, there is nothing any more.
  const pages = [0, 1950, 3900].flatMap((x, k) => [
    page(`Desk ${k + 1}`, x, 0),
    page(`Phone ${k + 1}`, x + 1340, 0, 390, 844),
  ]);
  const { shown } = look({ pages, words: [] }, 0.0287);
  expect(saysOf(shown)).toEqual([["Desk 1"], [], ["Desk 2"], [], ["De…"], ["Phone 3"]]);
});

it("shows a tab only with the whole name before it, and only above its own page", () => {
  const tops = ["Landing.One feature", "Landing.Menu of the page", "Landing.Ask"];
  const topsOf = (): readonly string[] => tops;
  const at = (zoom: number, name = "Landing"): readonly string[] =>
    saysOf(look({ pages: [page(name, 0, 0)], words: [] }, zoom, topsOf).shown)[0] ?? [];
  expect(at(0.5)).toEqual(["Landing", "One feature", "Menu of the page", "Ask"]);
  expect(at(0.17)).toEqual(["Landing", "One feature", "Menu o…"]);
  expect(at(0.06)).toEqual(["Landing"]);
  // The name of a page may be longer than the page, but no tab hangs over its edge.
  expect(at(0.139, "What one sees while nobody is signed in")).toHaveLength(1);
});

it("has the states of its page behind its name, and the tabs behind those", () => {
  const states: Given = {
    ...{ is: "signed out", states: ["signed out", "signed in"], canBeNone: false },
  };
  const at = (zoom: number, wide = 1280): readonly (readonly string[])[] => {
    const pages = [page("Landing", 0, 0, wide)];
    const { shown } = look({ pages, words: [] }, zoom, () => ["Landing.Ask"], states);
    const [titles = []] = shown.map((one) => one.titles);
    // Nothing lies on anything else, and only a word for a state says so.
    titles.slice(1).forEach(({ rect }, k) => {
      const before = titles[k]?.rect;
      expect(rect.x).toBeGreaterThanOrEqual((before?.x ?? 0) + (before?.wide ?? 0));
    });
    const kinds = [titles.filter(({ state }) => !state), titles.filter(({ state }) => state)];
    return kinds.map((all) => all.map(({ words }) => words));
  };
  expect(at(0.5)).toEqual([
    ["Landing", "Ask"],
    ["signed out", "signed in"],
  ]);
  // On a narrow page, it's the one that is shown and how many there are. Then only that, before the tab goes.
  expect(at(0.5, 450)).toEqual([
    ["Landing", "Ask"],
    ["signed out", "1/2"],
  ]);
  expect(at(0.5, 260)).toEqual([["Landing", "Ask"], ["1/2"]]);
  expect(at(0.5, 170)).toEqual([["Landing"], ["1/2"]]);
  // From afar they go, as they do at the boxes. The tabs stay.
  expect(at(0.4)).toEqual([["Landing", "Ask"], []]);
});

it("says behind all of that how many looks a part has, but only as a whole", () => {
  const says = ["signed out, 6 of 9", "6 of 9"];
  const looks = { wordsFor: ({ name = "" }) => (name.length % 2 > 0 ? says : []) };
  const at = (zoom: number, x: number): unknown => {
    const pages = [page("Sidebar", 0, 0, 280, 700), page("Next", x, 0)];
    const { shown } = look({ pages, words: [] }, zoom, () => ["Sidebar.Menu"], undefined, looks);
    return shown[0]?.titles.map(({ words, isLooks }) => (isLooks ? [words] : words));
  };
  expect(at(1, 330)).toEqual(["Sidebar", "Menu", ["signed out, 6 of 9"]]);
  expect(at(0.6, 330)).toEqual(["Sidebar", "Menu", ["6 of 9"]]);
  expect(at(0.5, 290)).toEqual(["Sidebar", "Menu"]);
  // From afar it goes along with the states, however much room there is.
  expect([at(0.47, 9000), at(0.4, 9000)]).toEqual([
    ["Sidebar", "Menu", ["signed out, 6 of 9"]],
    ["Sidebar", "Menu"],
  ]);
  const dice = new Dice(43);
  let count = 0;
  for (let k = 0; k < 200; k++) {
    const board = anyBoard(dice);
    for (const zoom of [1, 0.8, 0.6, 0.5]) {
      const { shown, around } = look(board, zoom, () => [], undefined, looks);
      const all = shown.flatMap(({ titles }) => titles);
      const mine = all.filter(({ isLooks }) => isLooks);
      expect(mine.every(({ words }) => says.includes(words))).toBe(true);
      for (const one of mine) {
        const others = [...around, ...all.filter((title) => title !== one).map(({ rect }) => rect)];
        expect(others.filter((rect) => isOn(one.rect, rect))).toEqual([]);
      }
      count += mine.length;
    }
  }
  expect(count).toBeGreaterThan(300);
});

it("isn't there without room above its page, and a heading there goes first", () => {
  const pages = [page("Above", 0, 0), page("Below", 0, 930)];
  const names = (zoom: number, words: Board["words"] = []): readonly string[] =>
    saysOf(look({ pages, words }, zoom).shown).map(([name = ""]) => name);
  expect(names(0.2)).toEqual(["Above", "Below"]);
  // Now the pages are only 23 pixels apart.
  expect(names(0.175)).toEqual(["Above", ""]);
  // A heading and a name need 45 of them, and a bit of air.
  const heading = [written("Chats", [0, 860])];
  expect(names(0.38, heading)).toEqual(["Above", "Below"]);
  expect(names(0.36, heading)).toEqual(["Above", ""]);
});

it("has its place while a page opens, and isn't there before that", () => {
  const view = { x: 0, y: 0, zoom: 0.3 };
  const full = { wide: 390, high: 844 };
  const board = (next: ReturnType<typeof partOf>): Around => {
    // The one that opens has a tab, and what is in it lies beside the long name of the first one.
    const pages = [
      ["A page with quite a long name", [0, 0], partOf(full)],
      ["Next", [450, -300], next],
      ["Last", [900, 0], partOf(full)],
    ] as const;
    const all = pages.map(([name, at, part]) => ({
      ...{ name, at, tops: [`${name}.Menu`], glide: { part, goal: { part: partOf(full) } } },
    }));
    return { view, pane: PANE, sheets: { all }, sentences: { from: () => [] } };
  };
  const small = { wide: 20, high: 40 };
  const [open, opening, before] = [partOf(full), partOf(small), partOf(small, false)].map((next) =>
    titlesOn(board(next), wideOf),
  );
  const words = open?.map((titles) => titles.map((title) => title.words));
  expect(words).toEqual([
    [expect.stringMatching(/^A page.*…$/)],
    ["Next", "Menu"],
    ["Last", "Menu"],
  ]);
  // Nothing moves while it opens. Before that, only its own names are missing.
  expect(opening).toEqual(open);
  expect(before).toEqual([open?.[0], [], open?.[2]]);
});

it("has no tab yet for what comes with a later step, and the others stand where they are", () => {
  const tops = ["Home.Ask", "Home.Menu"];
  const part = partOf({ wide: 390, high: 844 });
  const sheet = { name: "Home", at: [0, 0] as const, tops, glide: { part, goal: { part } } };
  const above = (later?: ReadonlySet<string>): readonly Title[] => {
    const board: Around = {
      ...{ view: { x: 195, y: 422, zoom: 1 }, pane: PANE, sheets: { all: [sheet] } },
      ...{ sentences: { from: () => [] }, playing: later && { later } },
    };
    return titlesOn(board, wideOf)[0] ?? [];
  };
  const all = above();
  expect(all.map(({ words }) => words)).toEqual(["Home", "Ask", "Menu"]);
  expect(above(new Set())).toEqual(all);
  expect(above(new Set(["Home.Ask"]))).toEqual([all[0], all[2]]);
  // What is in a box that isn't there isn't there either.
  expect(above(new Set(["Home"]))).toEqual([]);
});
