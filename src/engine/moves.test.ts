// Where one sees each row while its list changes. All of it is read from the table of places, so it's what a painter gets.
import { expect, it } from "vitest";
import { box, column, drawing, each, row, screen, table, text, title } from "#draw/index";
import { seenAt } from "#engine/beside";
import { BARE } from "#engine/fixture";
import type { Part } from "#engine/given";
import { Page, type Seen } from "#engine/moves-fixture";
import type { Skin } from "#skin/skin";

/** Eight rows of 50 fill what one sees. */
const Scores = drawing({
  Home: screen({ List: column.rest.scrolls({ Row: text.many.high(50) }) }),
});
const scores = (names: readonly string[]): object => ({ Row: each(names, (name) => name) });
const NAMES = [..."ABCDEFGHIJKLMNOPQRST"];
/** The same names, with the one at this place at another one. */
function moved(names: readonly string[], from: number, to: number): readonly string[] {
  const others = names.filter((_, k) => k !== from);
  return [...others.slice(0, to), names[from] as string, ...others.slice(to)];
}
const placesOf = (all: readonly Seen[]): Readonly<Record<string, number>> =>
  Object.fromEntries(all.map(({ says, at }) => [says, at]));
/** The first rows of a list that stands still. */
const still = (names: readonly string[]): readonly Seen[] =>
  names.slice(0, 8).map((says, k) => ({ says, at: k * 50, much: 1 }));

it("brings a row from place 7 to 3, and those that make room for it, slow at both ends", () => {
  const page = new Page(Scores, scores(NAMES));
  page.show(scores(moved(NAMES, 6, 2)));
  // First, everybody is where one saw them. The clock starts with the first picture.
  expect(placesOf(page.at(1000))).toEqual(placesOf(still(NAMES)));
  // After a tenth of the time, it's far less than a tenth of the way.
  expect(placesOf(page.at(1024)).G).toBe(300 - Math.round(200 * 0.028));
  const half = page.at(1120);
  expect(placesOf(half)).toEqual({ A: 0, B: 50, C: 125, D: 175, E: 225, F: 275, G: 200, H: 350 });
  // It lies over all others, and those that make room lie over the ones that stand still.
  expect(half.map(({ says }) => says).join("")).toBe("ABHCDEFG");
  expect(placesOf(page.at(1216)).G).toBe(100 + Math.round(200 * 0.028));
  expect(page.moves.isAny).toBe(true);
  expect(page.at(1240)).toEqual(still(moved(NAMES, 6, 2)));
  expect(page.moves.isAny).toBe(false);
});

it("brings the one that rises over the other when two neighbors change places", () => {
  const page = new Page(Scores, scores(NAMES));
  page.show(scores(moved(NAMES, 2, 1)));
  page.at(1000);
  // B could have gone just as well. But whoever looks sees that C has more now.
  const half = page.at(1120).map(({ says }) => says);
  expect(half.join("")).toBe("ADEFGHBC");
});

it("goes on from where one sees it when the list changes again, and never jumps", () => {
  const page = new Page(Scores, scores(NAMES));
  const lists = [moved(NAMES, 6, 2), moved(moved(NAMES, 6, 2), 7, 0), NAMES, moved(NAMES, 0, 5)];
  let before = placesOf(page.at(0));
  let far = 0;
  for (let time = 0; time <= 600; time += 4) {
    const next = time % 100 === 0 ? lists[time / 100] : undefined;
    if (next) {
      page.show(scores(next));
      // One picture shows both, so nothing of it is anywhere else.
      expect(placesOf(page.seen())).toEqual(before);
    }
    const now = placesOf(page.at(time));
    for (const [name, at] of Object.entries(now)) {
      far = Math.max(far, Math.abs(at - (before[name] ?? at)));
    }
    before = now;
  }
  // The longest way is one of 350 pixels, and in its middle that's 2.2 for each millisecond. Then come the pixels.
  expect(far).toBeLessThanOrEqual(Math.ceil((350 * 1.5 * 4) / 240) + 1);
  expect(page.at(700)).toEqual(still(moved(NAMES, 0, 5)));
});

it("lets one fade in at its place, and one that goes fade out at its own, below all others", () => {
  const page = new Page(Scores, scores(NAMES));
  const others = NAMES.filter((name) => name !== "C");
  page.show(scores([...others.slice(0, 4), "New", ...others.slice(4)]));
  const find = (all: readonly Seen[], name: string): Seen | undefined =>
    all.find(({ says }) => says === name);
  const [start, half] = [page.at(0), page.at(120)];
  expect([find(start, "New"), find(start, "C")]).toEqual([
    { says: "New", at: 200, much: 0 },
    { says: "C", at: 100, much: 1 },
  ]);
  expect([find(half, "New"), find(half, "C")]).toEqual([
    { says: "New", at: 200, much: 0.5 },
    { says: "C", at: 100, much: 0.5 },
  ]);
  // D and E have moved up over the place of C, and nobody else had to go anywhere.
  expect(half.map(({ says }) => says)).toEqual(["C", "A", "B", "New", "F", "G", "H", "D", "E"]);
  expect(placesOf(half)).toMatchObject({ D: 125, E: 175, F: 250, G: 300 });
  expect(
    page
      .at(240)
      .map(({ says }) => says)
      .join(""),
  ).toBe("ABDENewFGH");
});

it("goes on from where one saw it when a row comes back that has just gone", () => {
  const page = new Page(Scores, scores(NAMES));
  page.show(scores(NAMES.slice(1)));
  page.at(0);
  const half = page.at(120);
  expect(half[0]).toEqual({ says: "A", at: 0, much: 0.5 });
  page.show(scores(["B", "A", ...NAMES.slice(2)]));
  // It's the same one, and there is no second one of it.
  expect(page.seen().filter(({ says }) => says === "A")).toEqual([{ says: "A", at: 0, much: 0.5 }]);
  expect(placesOf(page.seen()).B).toBe(placesOf(half).B);
  page.at(130);
  expect(page.at(370)).toEqual(still(["B", "A", ...NAMES.slice(2)]));
});

it("turns at once when a row comes back that still goes, or the other way round", () => {
  const others = NAMES.filter((name) => name !== "C");
  for (const [first, then] of [
    [NAMES, others],
    [others, NAMES],
  ] as const) {
    const page = new Page(Scores, scores(first));
    page.show(scores(then));
    page.at(0);
    const muchAt = (time: number): number =>
      page.at(time).find(({ says }) => says === "C")?.much ?? 0;
    const much = [muchAt(100)];
    page.show(scores(first));
    for (let time = 110; time <= 360; time += 10) {
      much.push(muchAt(time));
    }
    // One never sees more of it and then less again.
    const sorted = [...much].sort((one, other) => (first === NAMES ? one - other : other - one));
    expect(much).toEqual(sorted);
    expect(much.at(-1)).toBe(first === NAMES ? 1 : 0);
  }
});

it("doesn't bring a row over the others when it comes back to where it was", () => {
  const page = new Page(Scores, scores(NAMES));
  page.show(scores(NAMES.filter((name) => name !== "C")));
  page.at(0);
  page.at(100);
  page.show(scores(NAMES));
  const levels = new Map([...page.moves.all()].map(([{ words }, level]) => [words[0], level]));
  // As long as one sees through it, it even lies below those that make room for it.
  expect([levels.get("C"), levels.get("D"), levels.get("H")]).toEqual([1, 2, 2]);
  // Anywhere else, it's the one that everybody looks at.
  page.show(scores(NAMES.filter((name) => name !== "C")));
  page.at(150);
  page.show(scores(moved(NAMES, 2, 6)));
  expect([...page.moves.all()].find(([{ words }]) => words[0] === "C")?.[1]).toBe(3);
});

it("moves nobody who is still where one saw them, however many come above", () => {
  const page = new Page(Scores, scores(NAMES));
  page.scrolled = 230;
  page.show(scores(NAMES));
  const before = page.at(0);
  page.show(scores(["X", "Y", "Z", ...NAMES]), 230 + 150);
  expect(page.moves.isAny).toBe(false);
  expect(page.at(0)).toEqual(before);
  // At the very top, one sees who comes in.
  page.scrolled = 0;
  page.show(scores(["W", "X", "Y", "Z", ...NAMES]));
  expect(page.moves.isAny).toBe(true);
});

it("is at once where nothing was, and where nobody has stayed", () => {
  const page = new Page(Scores, scores([]));
  for (const names of [["Gray 1", "Gray 2"], NAMES, [...NAMES].map((name) => `${name}2`), []]) {
    page.show(scores(names));
    expect(page.moves.isAny).toBe(false);
    expect(page.at(0)).toEqual(still(names));
  }
});

it("begins and ends just beyond the edge of what one sees, when it comes from far away or goes there", () => {
  const many = Array.from({ length: 10_000 }, (_, k) => `Row ${k}`);
  const page = new Page(Scores, scores(many));
  const list = page.listOf("Row");
  const gliding = (): readonly string[] =>
    list.rows.filter(({ glide }) => glide).map(({ words }) => words[0] as string);
  page.show(scores(moved(many, 9000, 2)));
  // Only those that one sees go anywhere, or did so far. The last one goes out of sight.
  const all = ["Row 2", "Row 3", "Row 4", "Row 5", "Row 6", "Row 7", "Row 9000"];
  expect([...gliding()].sort()).toEqual(all);
  // It comes from below, and one sees nothing of it before.
  expect(page.at(0).map(({ says }) => says)).not.toContain("Row 9000");
  expect(list.rows.find(({ words }) => words[0] === "Row 9000")?.glide?.y).toBe(400 - 100);
  expect(placesOf(page.at(120))["Row 9000"]).toBe(250);
  page.at(240);
  expect(gliding()).toEqual([]);
  // And back again. It keeps its row as long as one sees it, and then the list may let go of it.
  page.show(scores(many));
  page.at(1000);
  expect(placesOf(page.at(1120))["Row 9000"]).toBe(250);
  expect(list.rows.length).toBeLessThanOrEqual(200);
  page.at(1240);
  expect(page.at(1240)).toEqual(still(many));
});

it("brings a row that has gone far away to its place at once, when somebody scrolls meanwhile", () => {
  const page = new Page(Scores, scores(NAMES));
  page.show(scores(moved(NAMES, 2, 15)));
  page.at(0);
  // C ends below what one sees, and that's not where it belongs.
  expect(placesOf(page.at(120))).toMatchObject({ C: 250, D: 125, H: 325 });
  page.scrolled = 600;
  page.moves.scroll();
  expect(placesOf(page.seen())).toMatchObject({ C: 150, Q: 200 });
  // The others go on, and so does whatever fades in or out.
  expect(page.moves.isAny).toBe(true);
  page.scrolled = 0;
  expect(placesOf(page.at(180))).toMatchObject({ D: 100 + Math.round(50 * (1 - 0.84375)) });
  expect(page.at(240)).toEqual(still(moved(NAMES, 2, 15)));
});

it("keeps the way of one that is leaving, whatever comes in above it", () => {
  const far = moved(NAMES, 2, 15);
  const [page, alone] = [new Page(Scores, scores(NAMES)), new Page(Scores, scores(NAMES))];
  for (const one of [page, alone]) {
    one.show(scores(far));
    one.at(0);
  }
  let names = far;
  for (const time of [40, 80, 120, 160, 200]) {
    // Each of them is 50 pixels, and all of them push C further away.
    names = [`New ${time}`, ...names];
    page.show(scores(names));
    expect(placesOf(page.at(time)).C).toBe(placesOf(alone.at(time)).C);
  }
  // As soon as its place is in sight again, it comes back.
  page.show(scores(NAMES));
  page.at(210);
  expect(page.at(450)).toEqual(still(NAMES));
});

it("lets those that make room go equally far, also when they leave together", () => {
  const page = new Page(Scores, scores(NAMES));
  const news = Array.from({ length: 30 }, (_, k) => `New ${k}`);
  page.show(scores(["A", ...news, ...NAMES.slice(1)]));
  page.at(0);
  // 1,500 pixels are more than anybody can follow. When they have gone as far as one sees, they're away.
  const half = placesOf(page.at(120));
  expect([half.B, half.C, half.D]).toEqual([275, 325, 375]);
  expect(page.at(240).map(({ says }) => says)).toEqual(["A", ...news.slice(0, 7)]);
  // They come back the same way.
  page.show(scores(NAMES));
  page.at(1000);
  const back = placesOf(page.at(1120));
  expect([back.B, back.C, back.D]).toEqual([275, 325, 375]);
});

it("takes as long as the look says, and with 0 it's at once", () => {
  const skins: readonly (readonly [number, Partial<Skin>])[] = [
    [240, {}],
    [400, { many: { moves: 400 } }],
    [100, { many: { moves: 400 }, boxes: { "Home.List.Row": { moves: 100 } } }],
  ];
  for (const [takes, more] of skins) {
    const page = new Page(Scores, scores(NAMES), { skin: { ...BARE, ...more } });
    page.show(scores(moved(NAMES, 6, 2)));
    page.at(0);
    expect(placesOf(page.at(takes / 2)).G).toBe(200);
    page.at(takes - 1);
    expect(page.moves.isAny).toBe(true);
    page.at(takes);
    expect(page.moves.isAny).toBe(false);
  }
  const page = new Page(Scores, scores(NAMES), { skin: { ...BARE, many: { moves: 0 } } });
  page.show(scores(moved(NAMES, 6, 2).slice(1)));
  expect(page.moves.isAny).toBe(false);
  expect(page.at(0)).toEqual(still(moved(NAMES, 6, 2).slice(1)));
});

it("only stands on whole pixels of the screen, whatever its scale", () => {
  const page = new Page(Scores, scores(NAMES), { scale: 1.5 });
  page.show(scores(moved(NAMES, 6, 2)));
  for (let time = 0; time < 240; time += 5) {
    const all = page.at(time);
    expect(all.map(({ at }) => at)).toEqual(all.map(({ at }) => Math.round(at)));
    if (time === 120) {
      expect(placesOf(all).G).toBe(300);
    }
  }
});
it("draws one way for any number of changes between two pictures", () => {
  const page = new Page(Scores, scores(NAMES));
  for (let turn = 0; turn < 50; turn++) {
    page.show(scores(turn % 2 === 0 ? moved(NAMES, 6, 2) : NAMES));
  }
  page.show(scores(moved(NAMES, 6, 2)));
  page.at(0);
  expect(placesOf(page.at(120)).G).toBe(200);
  // There and back again is no way at all.
  page.show(scores(NAMES));
  page.show(scores(moved(NAMES, 6, 2)));
  expect(placesOf(page.at(120)).G).toBe(200);
  const other = new Page(Scores, scores(NAMES));
  other.show(scores(moved(NAMES, 6, 2)));
  other.show(scores(NAMES));
  expect(other.moves.isAny).toBe(false);
});

it("glides after a busy moment as well, in which there was no picture", () => {
  const page = new Page(Scores, scores(NAMES));
  page.show(scores(moved(NAMES, 1, 0)));
  page.at(0);
  page.at(100);
  // Meanwhile, the first ones have arrived. The others begin with the next picture, whenever that is.
  page.show(scores(moved(moved(NAMES, 1, 0), 3, 2)));
  expect(placesOf(page.at(1000))).toMatchObject({ B: 0, A: 50, C: 100, D: 150 });
  expect(placesOf(page.at(1120))).toMatchObject({ C: 125, D: 125 });
  expect(placesOf(page.at(1240))).toMatchObject({ C: 150, D: 100 });
});

it("never goes back when a picture between two frames says that it's later", () => {
  const page = new Page(Scores, scores(NAMES));
  page.show(scores(moved(NAMES, 6, 2)));
  page.at(100);
  const later = page.at(190);
  expect(page.at(186)).toEqual(later);
});

it("glides in a short list that stands in the middle of its box, or at the bottom", () => {
  const Row = text.many.high(50);
  const inMiddle = drawing({ Home: screen({ Box: column.rest({ Row: Row.at("middle") }) }) });
  const atBottom = drawing({ Home: screen({ Box: column.rest({ Row: Row.at("bottom") }) }) });
  for (const [tree, before, half] of [
    // Three rows in 400 pixels, and then four: the list itself begins further up.
    [inMiddle, [125, 175, 225], [113, 163, 238]],
    [atBottom, [250, 300, 350], [225, 275, 350]],
  ] as const) {
    const page = new Page(tree, scores(["A", "B", "C"]));
    expect(page.seen().map(({ at }) => at)).toEqual(before);
    page.show(scores(["A", "B", "New", "C"]));
    const placesAt = (time: number): readonly (number | undefined)[] => {
      const { A, B, C } = placesOf(page.at(time));
      return [A, B, C];
    };
    expect(placesAt(0)).toEqual(before);
    expect(placesAt(120)).toEqual(half);
  }
});

it("begins where a row really stood, however far the list says that it should be", () => {
  const Short = drawing({ Home: screen({ List: column.rest({ Row: text.many.high(50) }) }) });
  const page = new Page(Short, scores(["A", "B", "C"]));
  // No drawing leaves any room above the first row of a list. Whoever does that one day has nothing to do here.
  for (const one of page.listOf("Row").rows) {
    one.top += 30;
  }
  page.show(scores(["A", "B", "C", "D"]));
  expect(placesOf(page.at(0))).toMatchObject({ A: 30, B: 80, C: 130 });
  expect(placesOf(page.at(120))).toMatchObject({ A: 15, B: 65, C: 115 });
});

// --- more than one list

const Cards = drawing({
  Home: screen({
    All: column.rest.scrolls({
      First: column({ One: text.many.high(50) }),
      Second: column({ Head: title("Second"), Two: text.many.high(50) }),
    }),
  }),
});
const cards = (one: string, two: string): object => ({
  One: each([...one], (name) => name),
  Two: each([...two], (name) => name),
});

it("lets the rows of a box go along with it at once, when something else pushes that", () => {
  const page = new Page(Cards, cards("ABC", "XYZ"));
  // The second box and its title aren't rows, so they stand 50 pixels further down at once.
  page.show(cards("ABCD", "XYZ"));
  expect(placesOf(page.at(0))).toEqual({ A: 0, B: 50, C: 100, D: 150, X: 220, Y: 270, Z: 320 });
  expect(page.at(0).find(({ says }) => says === "D")?.much).toBe(0);
  page.at(240);
  // Both change. In the second one, everybody glides from where they stood in it.
  page.show(cards("ABCDE", "ZXY"));
  expect(placesOf(page.at(1000))).toMatchObject({ X: 270, Y: 320, Z: 370 });
  expect(placesOf(page.at(1240))).toMatchObject({ Z: 270, X: 320, Y: 370 });
});

const Groups = drawing({
  Home: screen({
    All: column.rest.scrolls({
      Group: column.many({ Name: title, Who: text.many.high(50) }),
    }),
  }),
});
interface Group {
  readonly id: string;
  readonly people: string;
}
const groups = (...all: readonly string[]): object => ({
  Group: each(
    all.map((one): Group => ({ id: one.slice(0, 2), people: one.slice(2) })),
    ({ id, people }) => ({ Name: id, Who: each([...people], (name) => name) }),
  ),
});

it("moves a row with all that is in it, and each row in it only as far as it moves there", () => {
  const page = new Page(Groups, groups("K:ABC", "G:XYZ"));
  expect(placesOf(page.at(0))).toEqual({
    ...{ "K:": 0, A: 20, B: 70, C: 120 },
    ...{ "G:": 170, X: 190, Y: 240, Z: 290 },
  });
  // Y goes from the second group to the first. Then that one is lower, and Z stays where one saw it.
  page.show(groups("K:ABCY", "G:XZ"));
  const places = (time: number): Readonly<Record<string, number>> => placesOf(page.at(time));
  expect(places(0)).toMatchObject({ "G:": 170, X: 190, Z: 290 });
  expect(places(120)).toMatchObject({ "G:": 195, X: 215, Z: 290 });
  expect(places(240)).toMatchObject({ "G:": 220, X: 240, Z: 290 });
});

it("brings all that is in a row along at once, when a look says that for the row", () => {
  const skin: Skin = { ...BARE, boxes: { "Home.All.Group": { moves: 0 } } };
  const page = new Page(Groups, groups("K:ABC", "G:XYZ"), { skin });
  page.show(groups("G:XZY", "K:ABC"));
  // Only Y and Z change places, and they do that where their group is now.
  expect(placesOf(page.at(0))).toEqual({
    ...{ "G:": 0, X: 20, Y: 70, Z: 120 },
    ...{ "K:": 170, A: 190, B: 240, C: 290 },
  });
  expect(placesOf(page.at(120))).toMatchObject({ "G:": 0, X: 20, Y: 95, Z: 95, "K:": 170 });
  expect(placesOf(page.at(240))).toMatchObject({ "G:": 0, X: 20, Z: 70, Y: 120, "K:": 170 });
});

it("takes along what is still on its way in a group, when that one goes", () => {
  const page = new Page(Groups, groups("K:ABC", "G:XYZ"));
  page.show(groups("K:ABC", "G:XZY"));
  page.at(0);
  expect(placesOf(page.at(120))).toMatchObject({ "G:": 170, X: 190, Y: 265, Z: 265 });
  page.show(groups("K:ABC"));
  // It fades out, and in there everybody goes on.
  expect(placesOf(page.seen())).toMatchObject({ "G:": 170, X: 190, Y: 265, Z: 265 });
  page.at(130);
  const later = page.at(180);
  expect(later.find(({ says }) => says === "G:")?.much).toBeLessThan(1);
  expect(placesOf(later)).toMatchObject({ Z: 240 + Math.round(50 * (1 - 0.84375)) });
  page.at(370);
  expect(page.moves.isAny).toBe(false);
});

it("doesn't move a group whose beginning is out of sight, when it grows there", () => {
  const page = new Page(Groups, groups("K:ABCDEFGHIJ", "G:XYZ"));
  page.scrolled = 200;
  page.show(groups("K:ABCDEFGHIJ", "G:XYZ"));
  const before = placesOf(page.at(0));
  page.show(groups("K:NABCDEFGHIJ", "G:XYZ"), 250);
  expect(page.moves.isAny).toBe(false);
  // Only the group itself begins further up.
  expect(placesOf(page.at(0))).toEqual({ ...before, "K:": -250 });
  // One of those that one sees goes. The ones below it move up, and nobody else does.
  page.show(groups("K:NABCDEFHIJ", "G:XYZ"));
  expect(placesOf(page.at(1000))).toMatchObject({ E: before.E, F: before.F, H: before.H });
  expect(placesOf(page.at(1240))).toMatchObject({ F: before.F, H: (before.H ?? 0) - 50 });
});

const Tabs = drawing({
  Home: screen({
    Bar: row.high(40).scrolls({ Tab: text.many.wide(60) }),
    Page: column.rest({ Says: text }),
  }),
});
it("goes sideways in a list that goes sideways", () => {
  const tabs = (names: string): object => ({
    Bar: null,
    Tab: each([...names], (name) => name),
    Says: "Hello",
  });
  const page = new Page(Tabs, tabs("ABCDEFG"));
  page.show(tabs("CABDEFG"));
  page.moves.step(0);
  page.moves.step(120);
  const list = page.listOf("Tab");
  expect(list.rows.map(({ glide }) => glide?.x)).toEqual([
    ...[60, -30, -30],
    ...[undefined, undefined, undefined, undefined],
  ]);
});

const tagsOf = (names: string): object => ({ Tag: each([...names], (name) => name) });
/** How far each row of a list in the first row of another one still has to go to the side. */
const glidesIn = (page: Page, outer: string, inner: string): readonly unknown[] => {
  const [first] = page.listOf(outer).rows;
  return page.listOf(inner, first).rows.map(({ glide }) => glide?.x);
};
it("goes sideways in a row of another list, however far something has pushed that down meanwhile", () => {
  const Tagged = drawing({
    Home: screen({ Above: text, All: column({ Run: row.many({ Tag: text.many.wide(20) }) }) }),
  });
  const tagged = (Above: string, tags: string): object => ({
    Above,
    Run: each([{ id: 1, tags }], (one) => tagsOf(one.tags)),
  });
  const page = new Page(Tagged, tagged("One line", "ABC"));
  // One more line above is as high as a tag is wide.
  page.show(tagged("So many letters that they need two lines", "CAB"));
  page.moves.step(0);
  expect(glidesIn(page, "Run", "Tag")).toEqual([40, -20, -20]);
});

const Boats = drawing({
  Home: screen({
    Boats: table({
      Boat: row.many({ Name: text, Tags: row({ Space: box.rest, Tag: text.many.wide(20) }) }),
    }),
  }),
});
it("keeps what stands at the end of a column there when that gets wider, and glides when it stays", () => {
  const boats = (...all: readonly string[]): object => ({
    Boat: each(
      all.map((tags, id) => ({ id, tags })),
      ({ tags }) => ({ Name: "Ada", ...tagsOf(tags) }),
    ),
  });
  const page = new Page(Boats, boats("AB", "XYZ"));
  page.show(boats("AB", "XYZVW"));
  page.moves.step(0);
  expect(glidesIn(page, "Boat", "Tag")).toEqual([undefined, undefined]);
  page.show(boats("BA", "XYZVW"));
  page.moves.step(0);
  expect(glidesIn(page, "Boat", "Tag")).toEqual([20, -20]);
});

it("takes along what stands at a box in it, such as an open menu", () => {
  const page = new Page(Scores, scores(NAMES));
  const list = page.listOf("Row");
  const [, , , , , , seventh] = list.rows;
  const at = page.part.list.cells.findIndex(({ rows }) => rows);
  page.show(scores(moved(NAMES, 6, 2)));
  const topOf = (): number =>
    seenAt([[page.part, at] as const, [seventh as Part, 0] as const], () => 0).box[1][0];
  page.at(0);
  expect(topOf()).toBe(300);
  page.at(120);
  expect(topOf()).toBe(200);
  page.at(240);
  expect(topOf()).toBe(100);
});
