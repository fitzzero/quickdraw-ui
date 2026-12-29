import { expect, it } from "vitest";
import type { Id } from "#engine/list";
import type { Point, Rect, Spot } from "#engine/shape";
import { cameraOf, type Eye, seenAt } from "#scene/eye";
import { type Asked, type Placed, placesFor } from "#scene/names";

function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}
const ROOM: Rect = { x: 290, y: 60, wide: 760, high: 700 };
/** Names above points of a scene, as the scene asks for them. */
function askedFrom(roll: () => number, eye: Eye, spots: readonly Spot[]): readonly Asked[] {
  const camera = cameraOf(eye);
  return spots.map(([x, y, z], id) => ({
    ...{ id, wide: 30 + Math.floor(roll() * 110), high: 20 },
    from: seenAt(camera, [x, y, z]),
    upTo: (step) => seenAt(camera, [x, y + 34 + 11 * step, z]),
  }));
}
const isOver = (one: Rect, other: Rect): boolean =>
  one.x < other.x + other.wide &&
  other.x < one.x + one.wide &&
  one.y < other.y + other.high &&
  other.y < one.y + one.high;
function overlapsIn(all: ReadonlyMap<Id, Placed>): readonly string[] {
  const some = [...all.values()];
  return some.flatMap((one, k) =>
    some
      .slice(k + 1)
      .flatMap(({ id, area }) => (isOver(one.area, area) ? [`${one.id} ${id}`] : [])),
  );
}
const HOME: Eye = { turn: -34, above: 37, far: 1520, at: [0, 60, 0], middle: [670, 440] };
const NOTHING: ReadonlyMap<Id, Placed> = new Map();

it("finds room for the names of 400 random scenes, and none lies over another one", () => {
  const roll = dice(2026);
  let [wanted, there] = [0, 0];
  const over: string[] = [];
  for (let scene = 0; scene < 400; scene++) {
    const eye = { ...HOME, turn: roll() * 360, above: 20 + roll() * 50 };
    const count = 2 + Math.floor(roll() * 7);
    const spots = Array.from(
      { length: count },
      (): Spot => [roll() * 700 - 350, 10 + roll() ** 2 * 290, roll() * 440 - 220],
    );
    const all = askedFrom(roll, eye, spots);
    const places = placesFor(all, ROOM, NOTHING);
    over.push(...overlapsIn(places).map((names) => `${scene}: ${names}`));
    wanted += count;
    there += places.size;
    for (const { area } of places.values()) {
      expect(area.x >= ROOM.x && area.x + area.wide <= ROOM.x + ROOM.wide).toBe(true);
    }
  }
  expect(over).toEqual([]);
  expect(wanted).toBeGreaterThan(1500);
  expect(there / wanted).toBeGreaterThan(0.99);
});

it("leaves each name where it is while somebody leans over the scene", () => {
  const roll = dice(31);
  let [pictures, moves] = [0, 0];
  for (let scene = 0; scene < 60; scene++) {
    const spots = Array.from(
      { length: 6 },
      (): Spot => [roll() * 700 - 350, 10 + roll() ** 2 * 290, roll() * 440 - 220],
    );
    const seed = Math.floor(roll() * 1000);
    let last: ReadonlyMap<Id, Placed> = NOTHING;
    for (let k = 0; k <= 60; k++) {
      const turn = HOME.turn + 6 * Math.sin((k / 60) * 2 * Math.PI);
      const all = askedFrom(dice(seed), { ...HOME, turn }, spots);
      const next = placesFor(all, ROOM, last);
      expect(overlapsIn(next)).toEqual([]);
      for (const [id, { step, isLeft }] of next) {
        const before = last.get(id);
        moves += before && (before.step !== step || before.isLeft !== isLeft) ? 1 : 0;
        pictures += 1;
      }
      last = next;
    }
  }
  expect(moves / pictures).toBeLessThan(0.01);
});

it("puts a name to the right of its line, or to the left where there is no room, or a bit higher", () => {
  const askedAt = (id: string, [x, y]: Point, wide = 80): Asked => ({
    ...{ id, wide, high: 20, from: [x, y] },
    upTo: (step) => [x, y - 30 - 10 * step],
  });
  const room: Rect = { x: 0, y: 0, wide: 400, high: 300 };
  const [free] = placesFor([askedAt("free", [100, 200])], room, NOTHING).values();
  expect(free).toMatchObject({ isLeft: false, step: 0, at: [106, 170] });
  const [edge] = placesFor([askedAt("edge", [370, 200])], room, NOTHING).values();
  expect(edge).toMatchObject({ isLeft: true, step: 0, at: [364, 170] });
  const two = [askedAt("one", [200, 200]), askedAt("two", [150, 200])];
  expect(placesFor(two, room, NOTHING).get("two")).toMatchObject({ isLeft: true, step: 0 });
  const narrow = { ...room, x: 100, wide: 300 };
  expect(placesFor(two, narrow, NOTHING).get("two")).toMatchObject({ isLeft: false, step: 3 });
  // Nothing at all is there for one that has no room anywhere.
  const crowd = placesFor([askedAt("wide", [200, 200], 600)], room, NOTHING);
  expect(crowd.size).toBe(0);
  const covered = placesFor([askedAt("free", [100, 200])], room, NOTHING, [
    { x: 110, y: 100, wide: 90, high: 90 },
  ]);
  expect(covered.get("free")?.isLeft).toBe(true);
});
