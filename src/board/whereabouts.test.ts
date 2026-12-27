// Where somebody is after a stroke, and what their hand says about that.
import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import type { Beside } from "#board/wire";
import { common, type Rect } from "#board/rect";
import { lookAt, onPane, type Pane, rectOnPane, type View } from "#board/view";
import { arrowsIn, type Lying, touchedBy, watch, watchPoint, whereIs } from "#board/whereabouts";

const [WIDE, HIGH] = [390, 844];
const page = (x: number, y: number): Rect => ({ x, y, wide: WIDE, high: HIGH });
/** What a stroke is about, when all of these lie there now, and lay there before. */
function touched(
  changes: readonly Change[],
  beside: Beside = {},
  now: Readonly<Record<string, Rect>> = {},
  before: Readonly<Record<string, Rect>> = {},
): readonly string[] {
  const find = (name: string): Lying | undefined => {
    const [rect, was] = [now[name], before[name]];
    return rect && { rect, before: was && [was.x, was.y] };
  };
  return [...touchedBy({ changes, beside }, find)].sort();
}
const arrow = { from: "Home.Save", to: "Done", does: "goes there" };

it("knows the pages of every kind of change, by the names that they have afterwards", () => {
  const box = { name: "Box" };
  expect(touched([{ do: "add", box }])).toEqual(["Box"]);
  expect(touched([{ do: "add", into: "Home.List", box }])).toEqual(["Home"]);
  expect(touched([{ do: "set", box: "Home.List", facts: { high: 40 } }])).toEqual(["Home"]);
  expect(touched([{ do: "remove", box: "Home.List" }])).toEqual(["Home"]);
  expect(touched([{ do: "rename", box: "Home.List", name: "Box" }])).toEqual(["Home"]);
  expect(touched([{ do: "move", box: "Home.List" }])).toEqual(["Home"]);
  expect(touched([{ do: "move", box: "Home.List", into: "Chat.Main" }])).toEqual(["Chat", "Home"]);
  // It's a page of its own now.
  expect(touched([{ do: "move", box: "Home.List", into: "" }])).toEqual(["Home", "List"]);
  expect(touched([{ do: "connect", arrow }])).toEqual(["Done", "Home"]);
  expect(touched([{ do: "disconnect", arrow }])).toEqual(["Done", "Home"]);
});

it("knows the arrows that a stroke has drawn, by the names that they have afterwards", () => {
  const connect = { do: "connect", arrow } as const;
  expect(arrowsIn([connect])).toEqual(["Home.Save -> Done"]);
  // With other words it's still the same one.
  const other = { do: "connect", arrow: { ...arrow, does: "opens" } } as const;
  expect(arrowsIn([connect, other])).toEqual(["Home.Save -> Done"]);
  expect(arrowsIn([connect, { do: "disconnect", arrow }])).toEqual([]);
  // Its page gets another name, or its button goes somewhere else.
  expect(arrowsIn([connect, { do: "rename", box: "Home", name: "Start" }])).toEqual([
    "Start.Save -> Done",
  ]);
  expect(arrowsIn([connect, { do: "move", box: "Home.Save", into: "Chat" }])).toEqual([
    "Chat.Save -> Done",
  ]);
  expect(arrowsIn([{ do: "add", box: { name: "Box" } }, connect])).toEqual(["Home.Save -> Done"]);
  expect(arrowsIn([{ do: "set", box: "Home.List", facts: { high: 40 } }])).toEqual([]);
});

it("goes along when a page gets another name, and forgets one that is gone at the end", () => {
  const set = { do: "set", box: "Home", facts: { high: 900 } } as const;
  const rename = { do: "rename", box: "Home", name: "Start" } as const;
  expect(touched([set, rename])).toEqual(["Start"]);
  expect(touched([set, { do: "remove", box: "Home" }])).toEqual([]);
  expect(touched([set, { do: "move", box: "Home", into: "Chat" }])).toEqual(["Chat"]);
  // Another one can have got that name since then.
  expect(
    touched([
      { do: "remove", box: "Home" },
      { do: "add", box: { name: "Home" } },
    ]),
  ).toEqual(["Home"]);
});

it("is nowhere after a hand has deleted a page, whoever got a part of it", () => {
  const changes = [
    { do: "move", box: "Desk.Side", into: "Phone" },
    { do: "remove", box: "Desk" },
  ] as const;
  expect(touched(changes, { places: { Desk: null } })).toEqual([]);
});

it("takes a new row as a whole, but not what has only made room for it", () => {
  const before = { A: page(0, 0), B: page(0, 1000), C: page(480, 1000), D: page(0, 2000) };
  // B and C are the new row. A goes to its end from far away, and what lay there goes down.
  const now = { A: page(960, 1000), B: page(0, 1000), C: page(480, 1000), D: page(0, 3000) };
  const at = (name: keyof typeof now): readonly [number, number] => [now[name].x, now[name].y];
  expect(touched([], { places: { A: at("A"), D: at("D") } }, now, before)).toEqual(["A"]);
  // The first one of a row often only goes down.
  const row = { A: page(0, 1000), B: page(480, 1000), C: page(960, 1000), D: page(0, 3000) };
  const from = { A: page(0, 0), B: page(480, 0), C: page(0, 1000), D: page(0, 2000) };
  const places = { A: [0, 1000], B: [480, 1000], C: [960, 1000], D: [0, 3000] } as const;
  expect(touched([], { places }, row, from)).toEqual(["A", "B", "C"]);
  // With the sentence beside it, but not with those of the rows below.
  const notes = [
    { id: "1", says: "Coming in", at: [-300, 1000] as const },
    { id: "2", says: "Chats", at: [0, 2900] as const },
  ];
  const words = { '"1': page(-300, 1000), '"2': page(0, 2900) };
  expect(
    touched([], { places, notes }, { ...row, ...words }, { ...from, '"2': page(0, 1900) }),
  ).toEqual(['"1', "A", "B", "C"]);
});

it("takes what only went up or down when there is nothing else", () => {
  const places = { A: [0, 500] } as const;
  expect(touched([], { places }, { A: page(0, 500) }, { A: page(0, 0) })).toEqual(["A"]);
  // A remark is where its box is, and one that is gone is nowhere.
  expect(touched([], { notes: [{ id: "1", says: "Why?", on: "Home.List" }] })).toEqual(["Home"]);
  expect(touched([], { notes: [{ id: "1", says: null }] })).toEqual([]);
});

it("follows the mouse, unless somebody types", () => {
  const pageAt = ([x]: readonly [number, number]): string | undefined =>
    x < 390 ? "Home" : undefined;
  expect(whereIs({ at: [10, 10], box: "Chat.List", does: "looks" }, pageAt)).toEqual(["Home"]);
  expect(whereIs({ at: [10, 10], box: "Chat.List", does: "types" }, pageAt)).toEqual(["Chat"]);
  // On the empty board, what is selected says more.
  expect(whereIs({ at: [500, 10], box: "Chat.List" }, pageAt)).toEqual(["Chat"]);
  expect(whereIs({ at: [500, 10] }, pageAt)).toEqual({ point: [500, 10] });
  expect(whereIs({ box: "Chat" }, pageAt)).toEqual(["Chat"]);
  expect(whereIs({ does: "thinks" }, pageAt)).toBeUndefined();
});

const PANE: Pane = { wide: 1400, high: 900, top: 46, bottom: 70, side: 24 };
const home = page(0, 0);
/** Where all of it is in the window. */
function seenIn(view: View, rect: Rect): Rect {
  const [x, y] = onPane(view, PANE, [rect.x, rect.y]);
  return { x, y, wide: rect.wide * view.zoom, high: rect.high * view.zoom };
}

it("stays where it is as long as one sees all of it, large enough to read", () => {
  const near = lookAt(PANE, home);
  expect(watch(near, PANE, [home])).toBe(near);
  // Another page of the same row, and it's in sight as well.
  const half = { ...near, zoom: 0.5 };
  expect(watch(half, PANE, [page(480, 0)])).toBe(half);
  expect(watch(half, PANE, [])).toBe(half);
  // It's in sight there, too, but so small that nobody could read it.
  const far = { x: 0, y: 0, zoom: 0.1 };
  expect(watch(far, PANE, [home]).zoom).toBeGreaterThan(0.8);
});

it("shows all of a page or a row, and once it does, nothing moves any more", () => {
  const row = [0, 480, 960, 1440].map((x) => page(x, 5000));
  for (const rects of [[page(9000, 0)], row, [home, page(20_000, 0)]]) {
    const view = watch({ x: 0, y: 0, zoom: 0.8 }, PANE, rects);
    for (const rect of rects) {
      const { x, y, wide, high } = seenIn(view, rect);
      expect(Math.min(x, y)).toBeGreaterThan(20);
      expect(x + wide).toBeLessThan(PANE.wide - 20);
      expect(y + high).toBeLessThan(PANE.high - PANE.bottom);
    }
    expect(watch(view, PANE, rects)).toBe(view);
  }
  // So far away that they don't fit, whatever one does. Even then it comes to rest.
  const rects = [home, page(400_000, 0)];
  const view = watch({ x: 0, y: 0, zoom: 0.8 }, PANE, rects);
  expect(watch(view, PANE, rects)).toBe(view);
});

it("goes only as far as it takes for a point of the empty board, and no nearer", () => {
  const view = { x: 0, y: 0, zoom: 0.5 };
  expect(watchPoint(view, PANE, [100, 100])).toBe(view);
  const next = watchPoint(view, PANE, [5000, 100]);
  expect(next.zoom).toBe(0.5);
  expect(next.y).toBe(0);
  const [x] = onPane(next, PANE, [5000, 100]);
  expect(x).toBeGreaterThan(1250);
  expect(x).toBeLessThan(1376);
  expect(watchPoint(next, PANE, [5000, 100])).toBe(next);
});

it("moves a watched page or point out from under the die", () => {
  for (const wide of [1280, 1000]) {
    const pane: Pane = { wide, high: 800, top: 86, bottom: 26, side: 24 };
    const die: Rect = { x: wide - 108, y: 696, wide: 96, high: 92 };
    const third = page(1120, 0);
    const start = lookAt(pane, { x: 0, y: -30, wide: 1510, high: 874 });
    expect(common(rectOnPane(start, pane, third), die)).toBeGreaterThan(0);
    const seen = watch(start, pane, [third], die);
    expect(common(rectOnPane(seen, pane, third), die)).toBe(0);
    expect(watch(seen, pane, [third], die)).toBe(seen);

    const corner = [1480, 820] as const;
    const pointed = watchPoint(start, pane, corner, die);
    const [px, py] = onPane(pointed, pane, corner);
    expect(px <= die.x - 40 || py <= die.y - 40).toBe(true);
    expect(watchPoint(pointed, pane, corner, die)).toBe(pointed);
  }
});
