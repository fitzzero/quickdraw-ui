import { expect, it } from "vitest";
import type { Id } from "#engine/list";
import type { Point, Spot } from "#engine/shape";
import { cameraOf, seenAt, standsAt } from "#scene/eye";
import { eyeFor, HOME } from "#scene/gaze";
import type { Given, Plot, Thing, Tower } from "#scene/given";
import { type Known, type Seen, seenFrom } from "#scene/seen";
import { Town } from "#scene/town";
import { nextTo, thingAt } from "#scene/under";
import { bones } from "#skin/bones";

function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}
const AREA = { x: 0, y: 0, wide: 900, high: 700 };
function givenFrom(roll: () => number, count: number): Given {
  const plots = Array.from(
    { length: 1 + Math.floor(roll() * 5) },
    (_, id): Plot => ({
      ...{ id: `plot ${id}`, name: `Plot ${id}` },
      size: 8 + roll() * 60,
    }),
  );
  const total = plots.reduce((sum, { size }) => sum + size, 0);
  const things = Array.from(
    { length: count },
    (_, id): Tower => ({
      ...{ id, name: `Thing ${id}`, on: plots[Math.floor(roll() * plots.length)]?.id },
      ...{ floor: (0.2 + roll() ** 2) * (total / count) * 0.5, high: roll() ** 3 * 8 },
    }),
  );
  return { says: "", most: 8, plots, things };
}
function seenOf(town: Town, around = HOME.around): Seen {
  const eye = eyeFor({ ...HOME, around }, AREA, true);
  return seenFrom(town, { eye, much: 1, area: AREA });
}
const newTown = (given: Given): Town => {
  const town = new Town(HOME.around);
  town.aim(given, bones.paper);
  town.settle();
  return town;
};
const middleOf = (one: Known): Point => {
  const { left, right, near, far } = one.blockIn(1);
  return [(left + right) / 2, (near + far) / 2];
};

it("shows each thing once, and all of them from every side", () => {
  const roll = dice(8);
  for (let round = 0; round < 40; round++) {
    const given = givenFrom(roll, 3 + Math.floor(roll() * 30));
    const { order, camera, eye } = seenOf(newTown(given), roll() * 360);
    expect(new Set(order.map(({ one }) => one.id)).size).toBe(given.things.length);
    // The last one in the order is never behind another one, so one can always point at its roof.
    const front = order.at(-1)?.one;
    const at = front && seenAt(camera, front.topIn(1));
    expect(at && thingAt({ ...seenOf(newTown(given)), order, camera, eye, flat: [] }, at)).toBe(
      front?.id,
    );
    expect(standsAt(eye)[1]).toBeGreaterThan(300);
  }
});

it("gets to everything with the arrows, from anywhere", () => {
  const roll = dice(41);
  const ways: readonly Point[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let [all, lost] = [0, 0];
  for (let round = 0; round < 60; round++) {
    const seen = seenOf(newTown(givenFrom(roll, 4 + Math.floor(roll() * 24))), roll() * 360);
    const first = nextTo(seen, undefined, [1, 0]);
    const found = new Set<Id | undefined>([first]);
    for (const id of found) {
      for (const way of ways) {
        found.add(nextTo(seen, id, way));
      }
    }
    all += seen.order.length;
    lost += seen.order.length - found.size;
  }
  expect(all).toBeGreaterThan(600);
  expect(lost).toBe(0);
});

it("leaves everybody else where they are while things come, go and change", () => {
  const roll = dice(1234);
  const start = givenFrom(roll, 8);
  const town = newTown({ ...start, things: start.things.slice(0, 5) });
  const pool = start.things as readonly Tower[];
  const here = new Set(pool.slice(0, 5).map(({ id }) => id));
  const moved: string[] = [];
  let last = new Map<Id, Point>();
  for (let update = 0; update < 300; update++) {
    const goes = pool[Math.floor(roll() * pool.length)]?.id ?? 0;
    if (update % 4 === 3 && !here.delete(goes)) {
      here.add(goes);
    }
    const things = pool
      .filter(({ id }) => here.has(id))
      .map((one) => ({ ...one, floor: one.floor * (0.96 + roll() * 0.08), high: roll() * 8 }));
    town.aim({ ...start, things }, bones.paper);
    town.advance(100, 100, undefined);
    const now = new Map(
      [...town.towers.values()].filter((one) => !one.isGone).map((one) => [one.id, middleOf(one)]),
    );
    for (const [id, [x, z]] of now) {
      const [u, v] = last.get(id) ?? [x, z];
      if (Math.hypot(x - u, z - v) > 1e-6) {
        moved.push(`${id} in ${update}`);
      }
    }
    last = now;
  }
  expect(moved).toEqual([]);
});

it("draws a line and a pane of one's own in their place, and finds them", () => {
  const plots: readonly Plot[] = [{ id: "pier", name: "Pier", size: 10 }];
  const [low, high]: [Spot, Spot] = [
    [0.1, 0.9, 0.5],
    [0.9, 0.9, 0.5],
  ];
  const things: readonly Thing[] = [
    {
      id: "road",
      name: "Road",
      through: [
        [0.1, 0, 0.1],
        [0.9, 0, 0.1],
      ],
      on: "pier",
    },
    { id: "house", name: "House", floor: 2, high: 2, on: "pier" },
    { id: "wire", name: "Wire", through: [low, high], thick: 3 },
    {
      ...{ id: "flag", name: "Flag", on: "pier" },
      upper: [
        [0.1, 0.5, 0.05],
        [0.3, 0.5, 0.05],
      ],
      lower: [
        [0.1, 0.2, 0.05],
        [0.3, 0.2, 0.05],
      ],
    },
  ];
  const seen = seenOf(newTown({ says: "", most: 8, plots, things }));
  // What lies on the floor is below everything that stands there.
  expect(seen.flat.map(({ id }) => id)).toEqual(["road"]);
  expect(seen.order.map(({ one }) => one.id).sort()).toEqual(["flag", "house", "wire"]);
  const { towers, loose } = newTown({ says: "", most: 8, plots, things });
  expect([towers.size, loose.size]).toEqual([1, 3]);
  const spotOf = (id: Id): Spot =>
    seen.order.find(({ one }) => one.id === id)?.one.topIn(1) ?? [0, 0, 0];
  expect(thingAt(seen, seenAt(seen.camera, spotOf("wire")))).toBe("wire");
  const [x, y, z] = spotOf("flag");
  expect(thingAt(seen, seenAt(seen.camera, [x + 20, y - 20, z]))).toBe("flag");
  const [road] = seen.flat;
  const [u, , w] = road?.topIn(1) ?? [0, 0, 0];
  expect(thingAt(seen, seenAt(seen.camera, [u + 200, 0, w]))).toBe("road");
  expect(thingAt(seen, [3, 3])).toBeUndefined();
  expect(cameraOf(seen.eye)).toEqual(seen.camera);
});
