// One thing without a number takes no other with it. Each of these comes from an app now and then: a value that a server leaves out, a
// division by nothing, or an address without a part of it.
import { expect, it } from "vitest";
import type { Id } from "#engine/list";
import { HARBOUR, Page } from "#scene/fixture";
import type { SceneOptions, Plot, Thing, Tower } from "#scene/given";
import { scene } from "#scene/scene";
import { soundOf } from "#scene/sound";
import { toldOf } from "#scene/told";
import { Town } from "#scene/town";
import { bones } from "#skin/bones";

const NONE = [Number.NaN, Number.POSITIVE_INFINITY, undefined, null, "3"] as unknown as number[];
const TWELVE: SceneOptions = {
  ...HARBOUR,
  things: Array.from(
    { length: 12 },
    (_, id): Tower => ({
      ...{ id, name: `Thing ${id}`, on: id % 3 === 0 ? "yard" : "pier" },
      ...{ floor: 1 + (id % 4), high: 1 + (id % 5) },
    }),
  ),
};
const withThing = (change: object): SceneOptions => ({
  ...TWELVE,
  things: TWELVE.things.map((one) => (one.id === 4 ? ({ ...one, ...change } as Thing) : one)),
});
const withPlot = (change: Partial<Plot>): SceneOptions => ({
  ...TWELVE,
  plots: (TWELVE.plots ?? []).map((one) => (one.id === "yard" ? { ...one, ...change } : one)),
});
/** How large the foot of each thing is, and how high it stands. */
function sizesIn(given: SceneOptions): ReadonlyMap<Id, readonly [area: number, tall: number]> {
  const town = new Town(-34);
  town.aim(soundOf(given), bones.paper);
  town.settle();
  return new Map(
    [...town.towers].map(([id, one]) => {
      const { left, right, near, far, high } = one.blockIn(1);
      return [id, [(right - left) * (far - near), high]];
    }),
  );
}
const isRight = (all: ReturnType<typeof sizesIn>): boolean =>
  all.size === 12 && [...all.values()].every(([area, tall]) => area > 40 && tall > 5);

it("shows all others, and rests, with one number that is none", () => {
  const usual = sizesIn(TWELVE);
  expect(isRight(usual)).toBe(true);
  for (const none of NONE) {
    for (const change of [{ floor: none }, { high: none }, { floor: none, high: none }]) {
      const given = withThing(change);
      const now = sizesIn(given);
      expect(isRight(now), JSON.stringify(change)).toBe(true);
      // Without a floor, it's as small as something can be, and without a height, as low.
      expect(now.get(4)?.[0]).toBeLessThan((usual.get(4)?.[0] ?? 0) + 1e-6);
      const others = [...usual].filter(([id]) => id !== 4 && Number(id) % 3 !== 0);
      for (const [id, [area, tall]] of others) {
        expect([now.get(id)?.[0], now.get(id)?.[1]]).toEqual([
          expect.closeTo(area, 6),
          expect.closeTo(tall, 6),
        ]);
      }
      const page = new Page(given).pass(3000);
      expect([page.next, page.shapes.count > 100]).toEqual([undefined, true]);
      expect(page.shapes.camera?.some(Number.isNaN)).toBe(false);
    }
  }
});

it("still has a tower when a server leaves out what it doesn't know of it", () => {
  for (const gone of [["floor"], ["high"], ["floor", "high"]]) {
    const things = TWELVE.things.map((one) =>
      one.id === 4
        ? (Object.fromEntries(Object.entries(one).filter(([key]) => !gone.includes(key))) as Thing)
        : one,
    );
    const given = { ...TWELVE, things };
    expect(isRight(sizesIn(given)), gone.join()).toBe(true);
    expect(scene(given).names.items).toHaveLength(12);
  }
});

it("has a piece of floor for what stands on a plot without a size, and says that it's too full", () => {
  for (const size of [0, -3, ...NONE]) {
    const given = withPlot({ size });
    expect(isRight(sizesIn(given)), String(size)).toBe(true);
    expect(toldOf(soundOf(given))).toContain('aria-label="Yard: 10 of 0, too full"');
  }
  const none = { ...TWELVE, plots: [{ id: "pier", name: "Pier", size: 0 }] };
  expect(isRight(sizesIn(none))).toBe(true);
});

it("leaves out a plot whose size nobody knows, with its name, as long as nothing stands on it", () => {
  for (const size of [0, -3, ...NONE]) {
    for (const sizes of [[size], [40, size, 16], [40, 16, 8, size, size, size, size, size]]) {
      const plots = sizes.map((one, id) => ({ id, name: `Plot ${id}`, size: one }));
      const page = new Page({ ...HARBOUR, plots, things: [] }).pass(3000);
      const about = `${String(size)} in ${sizes.length}`;
      const floats = page.shapes.floats.slice(0, page.shapes.count * 8);
      expect(floats.every(Number.isFinite), about).toBe(true);
      expect(page.live.html(page.room), about).not.toMatch(/NaN|Infinity/);
      const known = plots.filter((one) => [40, 16, 8].includes(one.size)).map(({ id }) => id);
      expect([...page.signs.keys()].sort(), about).toEqual(known);
      expect(page.next, about).toBeUndefined();
    }
  }
});

it("looks from the usual place when nobody knows from where", () => {
  const usual = new Page(HARBOUR).pass(3000).shapes.camera?.join();
  for (const none of NONE) {
    for (const stand of [
      { around: none, above: none },
      { around: none, above: 37 },
    ]) {
      const page = new Page({ ...HARBOUR, stand }).pass(3000);
      expect(page.shapes.camera?.join(), JSON.stringify(stand)).toBe(usual);
      expect(page.names.size).toBe(4);
    }
  }
});

it("draws a line and a pane with a point that is none", () => {
  const spot = [Number.NaN, 0.5, 0.5] as const;
  const things: readonly Thing[] = [
    ...HARBOUR.things,
    { id: "rope", name: "Rope", through: [spot, [1, 0.5, 0.5]], thick: Number.NaN },
    { id: "gate", name: "Gate", upper: [spot, [1, 1, 0]], lower: [[0, 0, 0], spot] },
  ];
  const page = new Page({ ...HARBOUR, things }).pass(3000);
  expect(page.next).toBeUndefined();
  expect([...page.shapes.floats.slice(0, page.shapes.count * 8)].some(Number.isNaN)).toBe(false);
});
