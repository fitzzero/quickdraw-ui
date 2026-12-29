// Where the words around a chart stand. Nothing may ever lie on anything else, whatever the lanes do and however long their
// names are.
import { expect, it } from "vitest";
import { compose, type Now } from "#chart/compose";
import { type ChartOptions, MOMENT, VALUE } from "#chart/given";
import { edgesFor, placeWords, shortened } from "#chart/room";
import { Sides } from "#chart/side";
import { spread } from "#chart/words";
import type { Id } from "#engine/list";
import type { Point } from "#engine/shape";
import type { Placing, SketchRoom } from "#engine/sketch";
import { bones } from "#skin/bones";

/** The same numbers each time. */
function diceWith(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at * 16_807 + 11) % 2_147_483_647;
    return at / 2_147_483_647;
  };
}
interface Put {
  readonly name: string;
  readonly id: Id;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly much: number;
}
type About = Omit<Now, "edges" | "paper" | "window" | "into" | "fade">;
const sizesWith =
  ({ given }: About, letters: number): SketchRoom["sizeOf"] =>
  (name, id) => {
    const says = given.lanes.find((lane) => lane.id === id)?.name ?? "00:00";
    const { length } = shortened(name === "Lane" ? says : "00:00");
    return { wide: length * 7 * letters + 8, high: 18 * letters + 4 };
  };
const edgesIn = (now: About, letters: number): Now["edges"] =>
  edgesFor(now.given, now.view, { sizeOf: sizesWith(now, letters), wide: now.size.wide });
/** All words of a chart, where they stand and how large they are. */
function wordsOf(now: About, letters = 1): readonly Put[] {
  const sizeOf = sizesWith(now, letters);
  const put: Put[] = [];
  const place = (name: string, [x, y]: Point, { id = "", from, much = 1 }: Placing = {}): void => {
    const { wide, high } = sizeOf(name, id) ?? { wide: 0, high: 0 };
    const left = from === "left" ? x : from === "right" ? x - wide : x - wide / 2;
    const top = y - high / 2;
    put.push({ name, id, left, top, right: left + wide, bottom: top + high, much });
  };
  const all: Now = {
    ...{ ...now, paper: bones.paper, into: undefined, fade: undefined },
    ...{ window: [now.given.from, now.given.from + now.given.step * 288] },
    edges: edgesIn(now, letters),
  };
  placeWords(compose(all, new Sides()), all, { sizeOf, place });
  return put.filter(({ much }) => much > 0.05);
}
const LONG = "A name that nobody would ever give to anything";
function givenWith(
  count: number,
  dice: () => number,
  depth: ChartOptions["depth"] = "each",
): ChartOptions {
  return {
    ...{ says: "", most: 32, unit: "kW", from: 0, step: 300 },
    ...(depth !== undefined && { depth }),
    lanes: Array.from({ length: count }, (_, n) => {
      const [base, wave, shift] = [dice() * 3, dice() * 4, dice() * 9];
      return {
        ...{ id: n, name: n % 3 === 0 ? LONG : `Lane ${n}` },
        of: Array.from({ length: 289 }, (__, k) =>
          Math.max(0, base + wave * Math.sin(k / 23 + shift)),
        ),
      };
    }),
  };
}
const touching = (all: readonly Put[]): readonly string[] =>
  all.flatMap((one, k) =>
    all.slice(k + 1).flatMap((other) => {
      const isApart =
        one.right <= other.left + 0.01 ||
        other.right <= one.left + 0.01 ||
        one.bottom <= other.top + 0.01 ||
        other.bottom <= one.top + 0.01;
      return isApart ? [] : [`${one.name} ${one.id} on ${other.name} ${other.id}`];
    }),
  );

it("never lays a word on another one, with one lane and with twelve, wherever one looks from", () => {
  const dice = diceWith(7);
  for (let round = 0; round < 240; round++) {
    const count = [1, 2, 4, 7, 12][round % 5] ?? 4;
    const depth = round % 3 === 0 ? "days" : "each";
    const given = givenWith(count, dice, depth);
    const size = { wide: 340 + dice() * 1000, high: 300 + dice() * 500 };
    const chosen = round % 2 === 0 ? Math.floor(dice() * count) : undefined;
    const words = wordsOf({
      ...{ given, size, front: [0, 1, dice()][round % 3] ?? 0 },
      lean: [dice() * 2 - 1, dice() * 2 - 1],
      hand: dice() > 0.3 ? [dice() * size.wide, dice() * size.high] : undefined,
      view: { chosen },
    });
    expect(touching(words), `round ${round}`).toEqual([]);
    const names = words.filter(({ name }) => name === "Lane");
    // On a narrow one there's only room for the short names, and for the chosen one.
    const isShort = (id: Id): boolean => id === chosen || Number(id) % 3 !== 0;
    const some = given.lanes.filter(({ id }) => size.wide > 520 || isShort(id));
    expect(names.length, `round ${round}`).toBeGreaterThanOrEqual(some.length);
    // They stay inside of the chart, from top to bottom.
    expect(Math.min(...names.map(({ top }) => top))).toBeGreaterThanOrEqual(-0.01);
    expect(Math.max(...names.map(({ bottom }) => bottom))).toBeLessThanOrEqual(size.high + 0.01);
  }
});

it("leaves out the last names when there's no room for all of them, but never the chosen one", () => {
  const given = givenWith(12, diceWith(3));
  const about = {
    given,
    size: { wide: 700, high: 130 },
    front: 1,
    lean: [0, 0],
    hand: undefined,
  } as const;
  const names = (chosen: Id | undefined): readonly Id[] =>
    wordsOf({ ...about, view: { chosen } })
      .filter(({ name }) => name === "Lane")
      .map(({ id }) => id);
  const some = names(undefined);
  expect(some.length).toBeLessThan(12);
  expect(some.length).toBeGreaterThan(3);
  expect(some).not.toContain(11);
  expect(names(11)).toContain(11);
});

it("keeps half of the width for itself, however large the letters are and however narrow the page", () => {
  const given = givenWith(4, diceWith(11));
  const cases = [280, 320, 390, 430, 600, 900].flatMap((wide) =>
    [0.8, 1, 1.5, 2, 3].flatMap((letters) =>
      [0, 0.2, 0.4, 0.6, 0.8, 1].flatMap((front) =>
        [undefined, 0, 1].map((chosen) => ({ wide, letters, front, chosen })),
      ),
    ),
  );
  const counts = new Set<number>();
  for (const { wide, letters, front, chosen } of cases) {
    const size = { wide, high: 420 };
    const about = { given, size, front, lean: [0, 0], hand: undefined, view: { chosen } } as const;
    const words = wordsOf(about, letters);
    const said = `${wide} wide, letters ${letters}, front ${front}, chosen ${chosen}`;
    expect(touching(words), said).toEqual([]);
    for (const { left, right, top, bottom } of words) {
      // One that is wider than the whole chart still begins there.
      expect(left, said).toBeGreaterThanOrEqual(-0.01);
      expect(right, said).toBeLessThanOrEqual(Math.max(wide, right - left) + 0.01);
      expect(top, said).toBeGreaterThanOrEqual(-0.01);
      expect(bottom, said).toBeLessThanOrEqual(size.high + 0.01);
    }
    const names = words.filter(({ name }) => name === "Lane").map(({ id }) => id);
    expect(chosen === undefined || names.includes(chosen), said).toBe(true);
    const { left, right } = edgesIn(about, letters);
    expect(left + right, said).toBeLessThanOrEqual(wide / 2 + 0.01);
    counts.add(names.length);
  }
  // The long names go first.
  expect([...counts].sort()).toEqual([0, 1, 2, 3, 4]);
});

it("says at the plane which moment that is, and what the chosen lane has there", () => {
  const given = givenWith(3, diceWith(5));
  const about = { given, size: { wide: 900, high: 460 }, lean: [0, 0], hand: [300, 200] } as const;
  const at = (front: number, chosen?: Id): readonly Put[] =>
    wordsOf({ ...about, front, view: { chosen } });
  for (const front of [0, 1]) {
    const moment = at(front).find(({ id }) => id === MOMENT);
    expect(moment?.top).toBeGreaterThanOrEqual(0);
    expect(at(front).some(({ id }) => id === VALUE)).toBe(false);
    const value = at(front, 1).find(({ id }) => id === VALUE);
    expect(value).toBeDefined();
    expect(Math.abs((value?.left ?? 0) - 300)).toBeLessThan(220);
  }
});

it("moves what stands below each other only as far as it has to", () => {
  expect(spread([10, 50, 90], 20, [0, 200])).toEqual([10, 50, 90]);
  // Two at the same place go apart to both sides, the front one below.
  expect(spread([50, 50], 20, [0, 200])).toEqual([60, 40]);
  // At an edge, all of them go the other way.
  expect(spread([0, 0, 0], 20, [10, 200])).toEqual([50, 30, 10]);
  expect(spread([200, 195], 20, [10, 200])).toEqual([200, 180]);
  const dice = diceWith(11);
  for (let round = 0; round < 200; round++) {
    const wanted = Array.from({ length: 1 + Math.floor(dice() * 12) }, () => dice() * 300);
    const found = spread(wanted, 20, [10, 290]);
    const sorted = [...found].sort((one, other) => one - other);
    sorted.forEach((one, k) => {
      expect(one).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(one).toBeLessThanOrEqual(290 + 1e-9);
      expect(k === 0 ? 20 : one - (sorted[k - 1] ?? 0)).toBeGreaterThanOrEqual(20 - 1e-9);
    });
    // They keep their order.
    const order = (all: readonly number[]): readonly number[] =>
      all.map((_, k) => k).sort((one, other) => (all[one] ?? 0) - (all[other] ?? 0) || other - one);
    expect(order(found)).toEqual(order(wanted));
  }
});

it("cuts a name that is too long, and leaves all others as they are", () => {
  expect(shortened("Photos")).toBe("Photos");
  expect(shortened(LONG)).toBe("A name that nobod…");
  expect([...shortened(LONG)]).toHaveLength(18);
});
