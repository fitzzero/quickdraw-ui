import { expect, it } from "vitest";
import type { Id } from "#engine/list";
import type { Point } from "#engine/shape";
import { Ground, type Takes } from "#scene/ground";
import type { Feet } from "#scene/order";

function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}
/** What is exactly full of it covers four fifths of it. */
const FLOOR = { wide: 520, deep: 470, holds: 64, each: (0.8 * 520 * 470) / 64 };
const AHEAD: Point = [0.56, 0.83];
const middleOf = ({ left, right, near, far }: Feet): Point => [
  (left + right) / 2,
  (near + far) / 2,
];
const areaOf = ({ left, right, near, far }: Feet): number => (right - left) * (far - near);
/** How much more floor the one with the most has for its size than the one with the least. */
function evenIn(all: ReadonlyMap<Id, Feet>, things: readonly Takes[]): number {
  const parts = things.map(({ id, size }) => areaOf(all.get(id) as Feet) / size);
  return Math.max(...parts) / Math.min(...parts);
}
function meet(all: ReadonlyMap<Id, Feet>): readonly string[] {
  const some = [...all];
  return some.flatMap(([id, one], k) =>
    some
      .slice(k + 1)
      .filter(
        ([, other]) =>
          one.left < other.right - 1e-6 &&
          other.left < one.right - 1e-6 &&
          one.near < other.far - 1e-6 &&
          other.near < one.far - 1e-6,
      )
      .map(([other]) => `${id} and ${other}`),
  );
}

it("leaves everything where it is through 1,800 updates, while things come and go", () => {
  const roll = dice(77);
  const ground = new Ground(FLOOR, AHEAD);
  let next = 0;
  const newThing = (): Takes => ({ id: next++, size: 0.4 + roll() ** 2 * 4 });
  let base: readonly Takes[] = Array.from({ length: 9 }, newThing);
  let last: ReadonlyMap<Id, Feet> = new Map();
  const moved: string[] = [];
  let came = 0;
  for (let update = 0; update < 1800; update++) {
    if (update % 6 === 5) {
      const taken = base.reduce((sum, { size }) => sum + size, 0);
      const isFull = taken > FLOOR.holds / 3 - 4.4;
      const goes = Math.floor(roll() * base.length);
      base = isFull ? base.filter((_, k) => k !== goes) : [...base, newThing()];
      came += isFull ? 0 : 1;
    }
    const all = base.map(({ id, size }) => ({ id, size: size * (0.96 + roll() * 0.08) }));
    const now = ground.arrange(all);
    expect(now.size).toBe(all.length);
    expect(meet(now)).toEqual([]);
    for (const [id, feet] of now) {
      const before = last.get(id);
      const [[x, z], [u, v]] = [middleOf(feet), middleOf(before ?? feet)];
      if (Math.hypot(x - u, z - v) > 1e-6) {
        moved.push(`${id} in ${update}`);
      }
    }
    last = now;
  }
  expect(came).toBeGreaterThan(100);
  expect(moved).toEqual([]);
});

it("gives twice as much floor to what is twice as large, and never two the same", () => {
  const roll = dice(5);
  for (let round = 0; round < 60; round++) {
    const ground = new Ground(FLOOR, AHEAD);
    const all = Array.from({ length: 3 + Math.floor(roll() * 20) }, (_, id) => ({
      id,
      size: 0.3 + roll() ** 2 * 5,
    }));
    // Later on, each of them can have grown a bit, and still stands where it did.
    ground.arrange(all);
    const later = all.map(({ id, size }) => ({ id, size: size * (1 + roll() * 0.08) }));
    const now = ground.arrange(later);
    expect(now.size).toBe(all.length);
    expect(meet(now)).toEqual([]);
    expect(evenIn(now, later)).toBeLessThan(1.0001);
    for (const { left, right, near, far } of now.values()) {
      expect(Math.min(left, near)).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(FLOOR.wide + 1e-6);
      expect(far).toBeLessThanOrEqual(FLOOR.deep + 1e-6);
    }
  }
});

it("makes all of them smaller by the same part when there are more than have room", () => {
  const ground = new Ground(FLOOR, AHEAD);
  const all = [30, 24, 18, 12, 9, 6, 3, 3].map((size, id) => ({ id, size }));
  const now = ground.arrange(all);
  expect(now.size).toBe(all.length);
  expect(meet(now)).toEqual([]);
  expect(evenIn(now, all)).toBeLessThan(1.0001);
  // Once there's room again, everything has its own size.
  const few = all.slice(4);
  const later = ground.arrange(few);
  expect(evenIn(later, few)).toBeLessThan(1.0001);
  const partOf = (feet: ReadonlyMap<Id, Feet>): number =>
    areaOf(feet.get(5) as Feet) / (6 * FLOOR.each);
  expect(partOf(now)).toBeLessThan(0.7);
  expect(partOf(later)).toBeCloseTo(1, 6);
});

it("has room for everything up to the last bit, however different it is, and none of it gets smaller", () => {
  const roll = dice(23);
  for (let round = 0; round < 300; round++) {
    const wide = 60 + roll() * 700;
    const floor = { wide, deep: 90 + roll() * 380, holds: 5 + roll() * 60, each: 0 };
    const own = { ...floor, each: (0.86 * floor.wide * floor.deep) / floor.holds };
    const ground = new Ground(own, AHEAD);
    const some = Array.from({ length: 1 + Math.floor(roll() * 40) }, () => Math.exp(roll() * 4));
    const sum = some.reduce((all, one) => all + one, 0);
    const full = some.map((size, id) => ({ id, size: (size / sum) * own.holds * 0.9999 }));
    const now = ground.arrange(full);
    expect(meet(now), `round ${round}`).toEqual([]);
    for (const { id, size } of full) {
      const { left, right, near, far } = now.get(id) as Feet;
      const [across, down] = [right - left, far - near];
      // What is nearly nothing is as large as one needs to see it.
      const isLeast = Math.min(across, down) < 7.001;
      const covers = across * down;
      expect(isLeast ? 1 : covers / (size * own.each), `round ${round}`).toBeCloseTo(1, 6);
      expect([left > 0, near > 0, right < own.wide, far < own.deep]).toEqual(Array(4).fill(true));
    }
  }
});

it("moves nobody while numbers go up and down, also on a floor that is full or too full", () => {
  const roll = dice(61);
  for (const taken of [0.6, 0.9, 1, 1.3, 2]) {
    const ground = new Ground(FLOOR, AHEAD);
    const some = Array.from({ length: 15 }, () => 0.3 + roll() ** 2 * 5);
    const by = (taken * FLOOR.holds) / some.reduce((sum, one) => sum + one, 0);
    const base = some.map((size, id) => ({ id, size: size * by }));
    const first = ground.arrange(base);
    let moved = 0;
    for (let update = 0; update < 200; update++) {
      const now = ground.arrange(
        base.map(({ id, size }) => ({ id, size: size * (0.93 + roll() * 0.14) })),
      );
      expect(meet(now)).toEqual([]);
      const isElsewhere = [...now].some(([id, feet]) => {
        const [[x, z], [u, v]] = [middleOf(feet), middleOf(first.get(id) as Feet)];
        return Math.hypot(x - u, z - v) > 1;
      });
      moved += isElsewhere ? 1 : 0;
    }
    expect(moved, `${taken}`).toBe(0);
  }
});

it("goes from a full floor to a too full one without a jump, and covers more and more of it", () => {
  const ground = new Ground(FLOOR, AHEAD);
  const all = [9, 8, 7, 7, 6, 5, 5, 4, 4, 3, 3, 2, 1].map((size, id) => ({ id, size }));
  let last = 0;
  for (let more = 0.5; more < 6; more *= 1.01) {
    const now = ground.arrange(all.map(({ id, size }) => ({ id, size: size * more })));
    expect(meet(now)).toEqual([]);
    const covers = [...now.values()].reduce((sum, feet) => sum + areaOf(feet), 0);
    const part = covers / (FLOOR.wide * FLOOR.deep);
    expect(part).toBeGreaterThan(last - 1e-9);
    expect(part - last).toBeLessThan(last === 0 ? 1 : 0.011);
    last = part;
  }
  expect(last).toBeGreaterThan(0.85);
  expect(last).toBeLessThan(0.9);
});

it("remembers for a while where something was, and gives that away when there is no other room", () => {
  const ground = new Ground(FLOOR, AHEAD);
  const all = [3, 4, 2, 5].map((size, id) => ({ id, size }));
  const before = ground.arrange(all);
  const gone = new Set([1]);
  const without = all.filter(({ id }) => id !== 1);
  const next = { id: "next", size: 4 };
  const meanwhile = ground.arrange([...without, next], FLOOR, gone);
  expect(ground.has(1)).toBe(true);
  expect(middleOf(meanwhile.get("next") as Feet)).not.toEqual(middleOf(before.get(1) as Feet));
  // It comes back, and stands where it did.
  expect(ground.arrange([...all, next], FLOOR).get(1)).toEqual(before.get(1));
  // By now, something large needs all that there is.
  const large = { id: "large", size: 34 };
  const later = ground.arrange([...without, next, large], FLOOR, gone);
  expect(meet(later)).toEqual([]);
  expect(later.size).toBe(5);
  expect(ground.has(1)).toBe(false);
});

it("stays as it is when the floor gets a bit wider, and begins anew when it's another one", () => {
  const ground = new Ground(FLOOR, AHEAD);
  const all = [3, 4, 2, 5].map((size, id) => ({ id, size }));
  const before = ground.arrange(all);
  const wider = { ...FLOOR, wide: 600, holds: (64 * 600) / 520 };
  const after = ground.arrange(all, wider);
  for (const { id } of all) {
    const [[x, z], [u, v]] = [middleOf(before.get(id) as Feet), middleOf(after.get(id) as Feet)];
    expect([u / x, v / z]).toEqual([expect.closeTo(600 / 520, 6), expect.closeTo(1, 6)]);
    expect(areaOf(after.get(id) as Feet)).toBeCloseTo(areaOf(before.get(id) as Feet), 6);
  }
  const narrow = ground.arrange(all, { ...FLOOR, wide: 90, holds: (64 * 90) / 520 });
  expect(meet(narrow)).toEqual([]);
  expect(narrow.size).toBe(4);
});

it("puts the first ones as far away as there is room", () => {
  const ground = new Ground(FLOOR, [0, 1]);
  const now = ground.arrange([
    { id: "high", size: 4 },
    { id: "low", size: 4 },
    { id: "last", size: 30 },
  ]);
  const [high, , last] = ["high", "low", "last"].map((id) => middleOf(now.get(id) as Feet)[1]);
  expect(high).toBeGreaterThan(last as number);
});
