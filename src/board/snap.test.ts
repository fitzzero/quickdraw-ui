// Whether a page that somebody pulls roughly comes to stand exactly: in line with the others, as far from them as they are
// from each other, or on a dot. And whether the thin lines say the truth about that.
import { describe, expect, it, vi } from "vitest";
import { briefly, type Guide, type Other } from "#board/in-line";
import { type Around, type How, PagePull, type Put } from "#board/page-pull";
import { center, end, type Point, type Rect, size, start, stretch, type Way } from "#board/rect";
import { Dice } from "#board/robot";
import { dotsApart, type Goal, Hold, offBy } from "#board/snap";
import { DESK, freePlace, isFree, PAGE_GAP, type Pane, PHONE } from "#board/view";

vi.setConfig({ testTimeout: 60_000 });

const PANE: Pane = { wide: 1400, high: 900, top: 46, bottom: 78, side: 24 };
/** So large that nothing hangs out of it. */
const WIDE: Pane = { wide: 6000, high: 4000, top: 0, bottom: 0, side: 0 };
/** So far off these hands may be, in pixels of the window. */
const [MOUSE, FINGER] = [8, 14];
const pageAt = (name: string, x: number, y: number, wide = 390, high = 844): Other => ({
  ...{ name, x, y, wide, high },
});
const [HOME, CART] = [pageAt("Home", 0, 0), pageAt("Cart", 480, 0, 390, 700)];
const aroundOf = (pages: readonly Other[], own: Partial<Around> = {}): Around => ({
  pages,
  taken: pages.map((one) => ({ ...one, gap: PAGE_GAP })),
  view: { x: 0, y: 0, zoom: 1 },
  ...{ pane: WIDE, reach: MOUSE },
  ...own,
});
const TWO = aroundOf([HOME, CART]);
/** The page that somebody pulls. */
const rawAt = ([x, y]: Point, wide = 300, high = 500): Rect => ({ x, y, wide, high });
/** What the thin lines say: where one of them is and whom it's about, or how long it is and between whom. */
const said = ({ guides }: Put): readonly string[] =>
  guides.map(({ from, says, of, ...guide }) => {
    const names = [...of].sort().join(" ");
    const isDown = from[0] === guide.to[0];
    return `${says ?? (isDown ? `x ${from[0]}` : `y ${from[1]}`)}${names && ` ${names}`}`;
  });
function putAt(raw: Point, around = TWO, how: How = "moved"): readonly [Point, readonly string[]] {
  const put = new PagePull().put(rawAt(raw), around, how);
  return [[put.rect.x, put.rect.y], said(put)];
}

describe("a page that somebody carries", () => {
  // Below both of them. There only a dot is near in the other direction, and one sees how far down that is.
  it.each([
    ["begins where another one begins", 486, 480, "x 480 Cart"],
    ["ends where it ends", 565, 570, "x 870 Cart"],
    ["has its middle where that one has it", 529, 525, "x 675 Cart"],
  ])("%s", (_, x, then, says) => {
    expect(putAt([x, 903])).toEqual([
      [then, 912],
      [says, "212 Cart"],
    ]);
  });
  it.each([
    ["is as high up as both of them", 5, 0, "y 0 Cart Home"],
    ["ends as far down as the next one", 195, 200, "y 700 Cart"],
    ["has its middle at the same height", 97, 100, "y 350 Cart"],
    ["ends as far down as the one behind that", 349, 344, "y 844 Home"],
  ])("%s", (_, y, then, says) => {
    // Of the one that it's in line with, one sees how far away that is, unless another one is in between.
    const isNext = says.includes("Cart");
    const expected = [
      [1008, then],
      [says, ...(isNext ? ["138 Cart"] : [])],
    ];
    expect(putAt([1003, y])).toEqual(expected);
  });
  it("is as far from the next one as others are from each other", () => {
    const lines = ["y 0 Cart Home", "90 Cart", "90 Cart Home"];
    expect(putAt([966, 4])).toEqual([[960, 0], lines]);
    expect(putAt([-385, -3])).toEqual([
      [-390, 0],
      ["y 0 Cart Home", "90 Home", "90 Cart Home"],
    ]);
  });
  it("shows both gaps at the same height", () => {
    const { guides } = new PagePull().put(rawAt([966, 4]), TWO, "moved");
    const gaps = guides.filter(({ says }) => says === "90");
    expect(gaps.map(({ from }) => from[1])).toEqual([250, 250]);
  });
  it("is right in the middle between two others, also at half of a pixel", () => {
    const shop = pageAt("Shop", 1201, 0);
    expect(putAt([642, 2], aroundOf([HOME, shop]))).toEqual([
      [645.5, 0],
      ["y 0 Home Shop", "256 Home", "256 Shop"],
    ]);
  });
  it("stands on a dot where nothing else is near, and then there is no line", () => {
    expect(putAt([2005, 1504])).toEqual([[2016, 1512], []]);
    expect(putAt([2005, 1504], aroundOf([]))).toEqual([[2016, 1512], []]);
  });
  it("means the lines of a neighbor and not the dot beside them", () => {
    // Five pixels from the line, and only four from a dot.
    const own = pageAt("Own", 485, 0);
    expect(putAt([490, 903], aroundOf([own]))[0]).toEqual([485, 912]);
  });
  it("lies on no other one, and is in line there as well", () => {
    const put = new PagePull().put(rawAt([500, 100]), TWO, "moved");
    expect(put.isThere).toBe(false);
    expect(isFree(put.rect, TWO.taken)).toBe(true);
    expect(said(put).length).toBeGreaterThan(0);
  });
  it("goes back into the window where it would hang out of it, but not when it's in line there", () => {
    // Both others begin 30 pixels above the window.
    const around = aroundOf([HOME, CART], { view: { x: 900, y: 435, zoom: 1 }, pane: PANE });
    const edge = 435 - PANE.high / 2 + PANE.top;
    expect(edge).toBe(31);
    expect(putAt([1003, 3], around)[0]).toEqual([1008, 0]);
    expect(putAt([1003, -40], around)[0]).toEqual([1008, 24]);
    expect(new PagePull().put(rawAt([1003, 3]), around, "moved").isThere).toBe(true);
    expect(new PagePull().put(rawAt([1003, -40]), around, "moved").isThere).toBe(false);
    // Up and down it's still where the hand has it, so there nothing further away counts.
    const narrow = aroundOf([HOME], { view: { x: 300, y: 400, zoom: 1 }, pane: PANE });
    expect(putAt([900, 15], narrow)).toEqual([[672, 24], []]);
  });
});

/** No dot is at any of its lines. */
const [ODD, LINE] = [pageAt("Odd", 487, 0), 487];
it("is as near from afar as from near, and a finger may be further off than a mouse", () => {
  for (const zoom of [0.25, 0.5, 1, 2]) {
    for (const reach of [MOUSE, FINGER]) {
      const around = aroundOf([ODD], { reach, view: { x: 0, y: 0, zoom } });
      const isIn = (far: number): boolean => {
        const raw = rawAt([LINE + far / zoom, 1100], ...PHONE);
        return new PagePull().put(raw, around, "moved").rect.x === LINE;
      };
      const all = [-reach - 1, 0.1 - reach, reach - 0.1, reach + 1].map(isIn);
      expect(all, `${zoom} ${reach}`).toEqual([false, true, true, false]);
    }
  }
});

describe("a page that somebody draws or puts down", () => {
  it("is in line when it's about there, because nobody sees its edges before", () => {
    for (const how of ["drawn", "pressed"] as const) {
      expect(putAt([980, 15], TWO, how)[0], how).toEqual([960, 0]);
    }
  });
  it("means the corner where the hand went down, and none of the other edges", () => {
    // Its right edge would be at that of the other one.
    expect(putAt([565, 903], TWO, "drawn")).toEqual([[576, 912], []]);
  });
});

describe("a page that somebody makes larger", () => {
  const stretched = (raw: Rect, ways: readonly Way[], around = TWO): readonly unknown[] => {
    const put = new PagePull().stretch(raw, ways, around);
    return [size(put.rect, ways[0] ?? 0), ...said(put)];
  };
  it("ends at a line of another page", () => {
    expect(stretched(rawAt([0, 1000], 474), [0])).toEqual([480, "x 480 Cart", "480"]);
    expect(stretched(rawAt([0, 1000], 671), [0])).toEqual([675, "x 675 Cart", "675"]);
    expect(stretched(rawAt([0, 1000], 877), [0])).toEqual([870, "x 870 Cart", "870"]);
    expect(stretched(rawAt([960, 0], 300, 693), [1])).toEqual([700, "y 700 Cart", "700 as Cart"]);
  });
  it("gets as large as another page, as a phone or as a desk", () => {
    expect(stretched(rawAt([960, 100], 300, 705), [1])).toEqual([700, "700 as Cart"]);
    const both = new PagePull().stretch(rawAt([0, 0], 385, 850), [0, 1], aroundOf([]));
    expect([[both.rect.wide, both.rect.high], said(both)]).toEqual([[...PHONE], ["390", "844"]]);
    const desk = new PagePull().stretch(rawAt([0, 0], 1286, 794), [0, 1], aroundOf([]));
    expect([desk.rect.wide, desk.rect.high]).toEqual([...DESK]);
  });
  it("ends as far before the next one as others are from each other", () => {
    const row = aroundOf([HOME, CART, pageAt("Pay", 1500, 0)]);
    expect(stretched(rawAt([960, 0], 455, 500), [0], row)[0]).toBe(450);
  });
  it("ends on a dot otherwise, and never gets smaller than a page can be", () => {
    expect(stretched(rawAt([0, 1000], 1003), [0])).toEqual([1008, "1008"]);
    expect(stretched(rawAt([0, 1000], 40), [0])).toEqual([200, "200"]);
  });
});

describe("what a hand holds", () => {
  const goals: readonly Goal[] = [
    { at: 100, key: "one" },
    { at: 110, key: "two" },
  ];
  const off = offBy(MOUSE, 1);
  it("is the nearer one of two, and the first one when both are as near", () => {
    const nearest = (at: number): string | undefined => new Hold().near(at, goals, off)[0]?.key;
    expect([91, 92, 103, 105, 107, 118, 119].map(nearest)).toEqual([
      ...[undefined, "one", "one", "one", "two", "two", undefined],
    ]);
  });
  it("stays the same until another one is clearly nearer, or until the hand goes on", () => {
    const hold = new Hold();
    const path = [103, 106, 107, 108, 104, 103, 102, 100, 88, 87];
    const held = path.map((at) => {
      const [best] = hold.near(at, goals, off);
      hold.keep(best);
      return best?.key;
    });
    const [one, two] = ["one", "two"];
    expect(held).toEqual([one, one, one, two, two, two, one, one, one, undefined]);
  });
});

describe("a hand that goes past a line", () => {
  const passed = (path: readonly number[]): readonly number[] => {
    const pull = new PagePull();
    const around = aroundOf([ODD]);
    return path.map((x) => pull.put(rawAt([x, 1100], ...PHONE), around, "moved").rect.x);
  };
  it("clicks into it and comes out again when it goes on, however slow it is", () => {
    for (const step of [0.5, 1, 3]) {
      const path = Array.from({ length: 80 / step }, (_, k) => LINE - 40 + k * step);
      const all = passed(path);
      const held = path.filter((_, k) => all[k] === LINE);
      const meant = path.filter((x) => x >= LINE - MOUSE && x <= LINE + MOUSE + 4);
      expect(held).toEqual(meant);
      // It never goes back meanwhile.
      expect([...all].sort((one, two) => one - two)).toEqual(all);
    }
  });
  it("clicks into it when a quick one stops there, and into nothing on its way", () => {
    expect(passed([-305, LINE - 7, 1100])).toEqual([-312, LINE, 1104]);
  });
});

/** A board as people make them: some pages in a row, some anywhere. No two of them lie on each other. */
function anyBoard(dice: Dice): readonly Other[] {
  const pages: Other[] = [];
  const count = 1 + dice.below(9);
  while (pages.length < count) {
    const [wide, high] = dice.pick([PHONE, PHONE, DESK, [200 + dice.below(400), 300] as const]);
    const last = pages.at(-1);
    const isBeside = last !== undefined && dice.next() < 0.6;
    const [x, y] = isBeside
      ? [end(last, 0) + 40 + dice.below(60), last.y]
      : [dice.below(4000) - 2000, dice.below(3000) - 1500];
    const { taken, view, pane } = aroundOf(pages);
    const free = freePlace({ x, y, wide, high }, taken, view, pane);
    // One that has come right between two others can be at half of a pixel.
    const half = dice.next() < 0.1 ? 0.5 : 0;
    const [left, top] = [Math.round(free.x) + half, Math.round(free.y)];
    pages.push(pageAt(`P${pages.length}`, left, top, free.wide, free.high));
  }
  return pages;
}
const BOTH = [0, 1] as const;
const linesOf = (rect: Rect, way: Way): readonly number[] => [
  start(rect, way),
  center(rect, way),
  end(rect, way),
];
/** What is wrong with a line. Every page that it names has to be exactly there, and so has the one that somebody pulls. */
function wrongWith({ from, to, says, of }: Guide, own: Rect, pages: readonly Other[]): string {
  const about = pages.filter(({ name }) => of.includes(name));
  if (about.length !== of.length || about.length === 0) {
    return "is about nobody";
  }
  const way: Way = from[0] === to[0] ? 0 : 1;
  if (says === undefined) {
    const at = from[way];
    const along = way === 0 ? 1 : 0;
    const all = [own, ...about];
    return all.every((one) => linesOf(one, way).includes(at)) &&
      from[along] === Math.min(...all.map((one) => start(one, along))) &&
      to[along] === Math.max(...all.map((one) => end(one, along)))
      ? ""
      : `isn't in line at ${at}`;
  }
  // A distance goes from the end of one page to where the next one begins.
  const along = way === 0 ? 1 : 0;
  const long = to[along] - from[along];
  const sides = about.length === 2 ? about : [own, ...about];
  const isRight =
    sides.some((one) => end(one, along) === from[along]) &&
    sides.some((one) => start(one, along) === to[along]);
  return isRight && says === String(Math.round(long)) ? "" : `isn't ${says} long`;
}

describe("whoever pulls anywhere", () => {
  const [PULLS, TURNS] = [2000, 100];
  it(`is exactly in line with whatever the lines name, ${PULLS} times`, () => {
    const dice = new Dice(5);
    const seen = { lines: 0, gaps: 0, dots: 0 };
    for (let turn = 0; turn < TURNS; turn++) {
      const pages = anyBoard(dice);
      for (let k = 0; k < PULLS / TURNS; k++) {
        const [near, zoom] = [dice.pick(pages), dice.pick([0.2, 0.5, 0.8, 1, 1.7])];
        const [reach, how] = [dice.pick([MOUSE, FINGER]), dice.pick(["moved", "pressed"] as const)];
        const view = { x: near.x, y: near.y, zoom };
        const around = aroundOf(pages, { reach, view, pane: PANE });
        const pull = new PagePull();
        const to: Point = [near.x + dice.from(-900, 900), near.y + dice.from(-900, 900)];
        const [wide, high] = dice.pick([PHONE, DESK]);
        pull.put(rawAt([to[0] - 200, to[1] - 90], wide, high), around, how);
        const put = pull.put(rawAt(to, wide, high), around, how);
        const says = `turn ${turn}, pull ${k}: ${JSON.stringify(put)}`;
        expect(put.guides.map((one) => wrongWith(one, put.rect, pages)).join(""), says).toBe("");
        expect(isFree(put.rect, around.taken), says).toBe(true);
        // One sees why for everything that it has clicked into.
        expect(put.holds.length > 0, says).toBe(put.guides.length > 0 && put.holds.length > 0);
        // Where nothing is in its way, it stays below the hand: that far off it may be, or a bit more once it holds.
        const isNear =
          !(put.isThere && how === "moved") ||
          BOTH.every(
            (way) => Math.abs(start(put.rect, way) - to[way]) * zoom < Math.max(reach, 16) + 4.5,
          );
        expect(isNear, says).toBe(true);
        seen.lines += put.guides.filter((one) => one.says === undefined).length;
        seen.gaps += put.guides.filter((one) => one.says !== undefined).length;
        seen.dots += put.guides.length === 0 ? 1 : 0;
      }
    }
    // All of that has really been there.
    expect(Math.min(seen.lines, seen.gaps, seen.dots)).toBeGreaterThan(100);
  });
  it(`makes a page exactly as large as whatever the lines say, ${PULLS} times`, () => {
    const dice = new Dice(6);
    const seen = { lines: 0, sizes: 0 };
    for (let turn = 0; turn < TURNS; turn++) {
      const pages = anyBoard(dice);
      for (let k = 0; k < PULLS / TURNS; k++) {
        const [page, zoom] = [dice.pick(pages), dice.pick([0.2, 0.5, 1, 1.7])];
        const view = { x: page.x, y: page.y, zoom };
        const others = pages.filter((one) => one !== page);
        const around = aroundOf(others, { view, pane: PANE, reach: dice.pick([MOUSE, FINGER]) });
        const ways = dice.pick([[0], [1], [0, 1]] as const);
        const raw = ways.reduce<Rect>(
          (now, way) => {
            const first = start(page, way);
            return stretch(now, way, first, end(page, way) + dice.from(-400, 700));
          },
          rawAt([page.x, page.y], page.wide, page.high),
        );
        const { rect, guides } = new PagePull().stretch(raw, ways, around);
        const says = `turn ${turn}, pull ${k}: ${JSON.stringify([rect, guides])}`;
        expect([rect.wide, rect.high].every(Number.isInteger), says).toBe(true);
        const lines = guides.filter(({ of }) => of.length > 0);
        expect(lines.map((one) => wrongWith(one, rect, others)).join(""), says).toBe("");
        // Its size stands beside it, and whose size that is as well.
        const sizes = guides.filter(({ of }) => of.length === 0).map((one) => one.says ?? "");
        expect(sizes.length, says).toBe(ways.length);
        for (const [nth, way] of ways.entries()) {
          const [long, name] = (sizes[nth] ?? "").split(" as ");
          expect(long, says).toBe(String(size(rect, way)));
          const like = others.find((one) => one.name === name);
          expect(size(like ?? rect, way), says).toBe(size(rect, way));
          seen.sizes += like ? 1 : 0;
        }
        seen.lines += lines.length;
      }
    }
    expect(Math.min(seen.lines, seen.sizes)).toBeGreaterThan(100);
  });
  it("sees nothing flicker while the hand trembles by two pixels", () => {
    const dice = new Dice(8);
    for (let turn = 0; turn < 400; turn++) {
      const pages = anyBoard(dice);
      const [near, zoom] = [dice.pick(pages), dice.pick([0.2, 0.5, 1, 1.7])];
      const view = { x: near.x, y: near.y, zoom };
      const around = aroundOf(pages, { view, pane: PANE });
      const [pull, how] = [new PagePull(), dice.pick(["moved", "pressed"] as const)];
      const at: Point = [near.x + dice.from(-900, 900), near.y + dice.from(-900, 900)];
      const trembles = (): Point => [
        at[0] + dice.from(-2, 2) / zoom,
        at[1] + dice.from(-2, 2) / zoom,
      ];
      const places = Array.from({ length: 24 }, () => {
        const { x, y } = pull.put(rawAt(trembles(), ...PHONE), around, how).rect;
        return `${x} ${y}`;
      });
      const changes = places.filter((one, k) => k > 0 && one !== places[k - 1]);
      // It can come to another place once more, but never goes back to one that it has left.
      expect(new Set(places).size, `turn ${turn}: ${places.join(", ")}`).toBe(changes.length + 1);
    }
  });
});

it("lets go of everything while somebody holds the key for that, and forgets what it held", () => {
  const [around, pull] = [aroundOf([ODD]), new PagePull()];
  const loose = { ...around, reach: undefined };
  const put = (x: number, now = around): Put => pull.put(rawAt([x, 1000], ...PHONE), now, "moved");
  expect([LINE + 7, LINE + 11.4].map((x) => put(x).rect.x)).toEqual([LINE, LINE]);
  const free = put(LINE + 11.4, loose);
  expect([free.rect.x, free.rect.y, free.guides, free.holds]).toEqual([498, 1000, [], []]);
  // That's further off than a new pull may be. So now it's on a dot.
  expect(put(LINE + 11.4).rect.x).toBe(504);
  // Its size is still there to read, but clicks into nothing.
  const large = new PagePull().stretch(rawAt([0, 1000], 383), [0], loose);
  expect([large.rect.wide, said(large)]).toEqual([383, ["383"]]);
});

it("knows how far the dots are from each other: as far as one sees them", () => {
  expect([0.1, 0.3, 0.5, 0.7, 1, 1.4, 3].map(dotsApart)).toEqual([192, 96, 48, 24, 24, 12, 6]);
});

it("reads a name in one short line", () => {
  expect(briefly("  See you\nthere")).toBe("See you");
  expect(briefly("A name that is much longer than anybody reads")).toBe(
    "A name that is much long…",
  );
  expect(briefly("👋".repeat(30))).toBe(`${"👋".repeat(24)}…`);
  expect(briefly("one\ttwo")).toBe("one");
});
