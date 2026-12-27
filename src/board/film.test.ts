// How one watches somebody draw. Each new box opens once, and none before the one around it.
import { describe, expect, it, vi } from "vitest";
import { change } from "#bones/change";
import type { Change } from "#bones/act";
import { type Box, entries, type Tree } from "#bones/tree";
import { oddTree, withSame } from "#board/drawings";
import { type Film, type Filmed, filmOf, marksOf, newOn } from "#board/film";
import { MEANS, pageOf } from "#board/fixture";
import { layPage } from "#board/lay";
import { Dice } from "#board/robot";

// A busy machine takes its time for a thousand drawings.
vi.setConfig({ testTimeout: 60_000 });

const laidIn = (tree: Tree, name: string): Filmed["laid"] => layPage(tree, name, MEANS);
const all = (laid: Filmed["laid"]): readonly number[] =>
  newOn(laid, [{ path: laid.page.screen, isNew: true }]);
const namesOf = ({ cues }: Film, { page }: Filmed["laid"]): string =>
  cues.map(({ at }) => page.cells[at]?.box.name).join(" ");

const PAGE = pageOf(`Trips: screen, 390 x 844
  Head: 64 high, row
    "Your trips": title, rest
    "New": button
  List: rest
    Trip: row, 76 high
      Photo: picture, 76 wide
      Name: title "Lisbon"
  "Pack": button`);

describe("a film", () => {
  it("opens the page, then what holds others, and then what is in them as one reads it", () => {
    const film = filmOf([{ name: "Trips", laid: PAGE, boxes: all(PAGE) }]);
    expect(namesOf(film, PAGE)).toBe("Trips Head List Trip Your trips New Photo Name Pack");
    expect(film.cues[0]?.time).toBe(0);
    // The page has some time for itself. After that it begins quickly and ends softly.
    const times = film.cues.map(({ time }) => time);
    const beats = times.slice(2).map((time, k) => time - (times[k + 1] ?? 0));
    expect(times[1]).toBeGreaterThan(150);
    expect(beats.at(-1)).toBeGreaterThan((beats[0] ?? 0) * 1.5);
    expect(beats.every((beat, k) => beat >= (beats[k - 1] ?? 0))).toBe(true);
    expect(times.at(-1)).toBeLessThan(1000);
  });
  it("shows the star at the first corner, and then behind each word", () => {
    const { stops } = filmOf([{ name: "Trips", laid: PAGE, boxes: all(PAGE) }]);
    const at = (name: string): number => PAGE.page.cells.findIndex(({ box }) => box.name === name);
    const { x, y, w, h } = PAGE.part;
    const [first, corner, title] = stops;
    expect(first).toMatchObject({ point: [0, 0], time: -200 });
    expect(corner).toMatchObject({ point: [390, 844], time: 0 });
    // The title has all the room beside the button. Its words are much shorter.
    const head = at("Your trips");
    expect(title?.point[0]).toBeLessThan((x[head] ?? 0) + (w[head] ?? 0) / 2);
    expect(title?.point[1]).toBe((y[head] ?? 0) + (h[head] ?? 0));
    // It never waits for the next box: it leaves before that opens. What holds others opens by itself.
    expect(stops).toHaveLength(2 + 5);
  });
  it("has one box there at once, and one page of forty within two and a half seconds", () => {
    const one = filmOf([{ name: "Trips", laid: PAGE, boxes: [8] }]);
    expect(one.cues).toEqual([{ page: "Trips", at: 8, time: 0 }]);
    const [names, long] = [Array.from({ length: 300 }, (_, k) => `"Word ${k}": text`), 2500];
    const laid = pageOf(`Many: screen, 390 x 844\n  ${names.join("\n  ")}`);
    const ends = [5, 40, 301].map((count) => {
      const film = filmOf([{ name: "Many", laid, boxes: all(laid).slice(0, count) }]);
      return film.cues.at(-1)?.time ?? 0;
    });
    expect(ends[0]).toBeLessThan(500);
    expect(ends[1]).toBeLessThan(2000);
    expect(ends[2]).toBeLessThanOrEqual(long);
    expect(ends[2]).toBeGreaterThan(long * 0.95);
  });
  it("shows one page after another, all of them within five seconds", () => {
    const names = Array.from({ length: 12 }, (_, k) => `Page ${k}`);
    const pages = names.map((name) => ({ name, laid: PAGE, boxes: all(PAGE) }));
    const { cues, stops } = filmOf(pages);
    expect([...new Set(cues.map(({ page }) => page))]).toEqual(names);
    expect(cues.at(-1)?.time).toBeLessThanOrEqual(5000);
    // The star is on its way to the next page once the one before is done.
    const next = stops.find(({ page }) => page === "Page 1");
    expect(next?.time).toBeCloseTo(cues.filter(({ page }) => page === "Page 0").at(-1)?.time ?? 0);
  });
  it("has all of a page there at once from afar", () => {
    const far = { laid: PAGE, boxes: all(PAGE), isFar: true };
    const { cues, stops } = filmOf(["One", "Two"].map((name) => ({ name, ...far })));
    expect(new Set(cues.map(({ time }) => time))).toEqual(new Set([0, 200]));
    expect(stops).toHaveLength(4);
  });
  it("opens every box once and in order, whatever somebody draws", () => {
    for (let seed = 0; seed < 1000; seed++) {
      const dice = new Dice(seed);
      const tree = withSame(dice, oddTree(dice));
      const pages = tree.boxes.map(({ name }) => {
        const laid = laidIn(tree, name);
        // Any of them, and all that is in those.
        const some = laid.page.cells.filter(() => dice.next() < 0.2);
        const boxes = all(laid).filter((at) => some.some((one) => one.at <= at && at < one.end));
        return { name, laid, boxes, isFar: dice.next() < 0.1 };
      });
      const film = filmOf(pages);
      check(film, pages);
    }
  });
});
/** Whether each of these boxes opens once, after the one around it, and all of them in time. */
function check({ cues, stops }: Film, pages: readonly Filmed[]): void {
  const inOrder = (list: readonly { readonly time: number }[]): boolean =>
    list.every(({ time }, k) => time > (list[k - 1]?.time ?? -200) - 0.001);
  expect(inOrder(cues) && inOrder(stops)).toBe(true);
  expect(cues.at(-1)?.time ?? 0).toBeLessThanOrEqual(5001);
  for (const { name, laid, boxes } of pages) {
    const own = cues.filter(({ page }) => page === name);
    expect(own.map(({ at }) => at).sort((one, two) => one - two)).toEqual(boxes);
    expect((own.at(-1)?.time ?? 0) - (own[0]?.time ?? 0)).toBeLessThanOrEqual(2500);
    const place = new Map(own.map(({ at }, k) => [at, k]));
    for (const { at } of own) {
      const { up } = laid.page.cells[at] ?? {};
      expect(place.get(up ?? -1) ?? -1).toBeLessThan(place.get(at) ?? 0);
    }
    const points = stops.filter(({ page }) => page === name).flatMap(({ point }) => point);
    expect(points.every(Number.isFinite)).toBe(true);
  }
}

describe("what is new", () => {
  const NAMES = Array.from({ length: 30 }, (_, k) => `Box ${k}`);
  /** So wide is each box that was there before, and each one that a stroke adds. Nothing changes that. */
  const [OLD, NEW] = [1000, 2000];
  const anyBox = (dice: Dice, wide: number, deep: number): Box => ({
    ...{ name: dice.pick(NAMES), wide },
    ...(deep > 0 && { inside: uniqueIn(dice, wide, deep) }),
  });
  const uniqueIn = (dice: Dice, wide: number, deep: number): readonly Box[] => {
    const some = Array.from({ length: dice.below(4) }, () => anyBox(dice, wide, deep - 1));
    return some.filter(({ name }, k) => some.findIndex((one) => one.name === name) === k);
  };
  /** Any change at all, whether it can be done or not. */
  function anyChange(dice: Dice, tree: Tree): Change {
    const any = (): string => dice.pick(entries(tree)).path;
    const some: readonly (() => Change)[] = [
      () => ({ do: "add", into: any(), box: anyBox(dice, NEW, 2) }),
      () => ({ do: "add", box: { ...anyBox(dice, NEW, 2), kind: "screen" } }),
      () => ({ do: "move", box: any(), into: any() }),
      () => ({ do: "move", box: any(), into: "" }),
      () => ({ do: "rename", box: any(), name: dice.pick(NAMES) }),
      () => ({ do: "remove", box: any() }),
      () => ({ do: "set", box: any(), facts: { high: 40 } }),
    ];
    return dice.pick(some)();
  }

  it("is what a stroke has added, wherever it is afterwards, and nothing else", () => {
    let count = 0;
    for (let seed = 0; seed < 1000; seed++) {
      const dice = new Dice(seed);
      const names = dice.shuffle(NAMES).slice(0, 3);
      const boxes = names.map((name) => ({ ...anyBox(dice, OLD, 3), name }));
      let tree: Tree = { boxes, arrows: [] };
      const done: Change[] = [];
      for (let k = 0; k < 1 + dice.below(8); k++) {
        const { tree: next, did } = change(tree, [anyChange(dice, tree)]);
        done.push(...did.map((one) => one.done));
        tree = next;
      }
      const marks = marksOf(done);
      for (const { name } of tree.boxes) {
        const laid = laidIn(tree, name);
        const seen = laid.page.cells.filter(({ at, isBare }) => laid.part.isThere[at] && !isBare);
        const wanted = seen.filter(({ box }) => box.wide === NEW).map(({ at }) => at);
        expect(newOn(laid, marks), `seed ${seed}, ${name}`).toEqual(wanted);
        count += wanted.length;
      }
    }
    expect(count).toBeGreaterThan(2000);
  });
});
