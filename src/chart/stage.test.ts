// A chart fits into its box in every size, with room for its words, and from the front it's exactly as large as that.
import { expect, it } from "vitest";
import { type Edges, eyeOf, highOf, stageFor, topOf } from "#chart/stage";
import type { Spot } from "#engine/shape";
import { cameraOf, seenAt } from "#scene/eye";

const EDGES: Edges = { left: 50, right: 110, top: 26, bottom: 28, wall: 74, half: 27 };
const SIZES = [
  [320, 200],
  [600, 320],
  [900, 460],
  [1400, 420],
  [500, 700],
] as const;

it("is one pixel for each pixel from the front", () => {
  for (const [wide, high] of SIZES) {
    const stage = stageFor({ wide, high }, EDGES, { count: 4, isSum: true });
    const camera = cameraOf(eyeOf(stage, 1, [1, -1]));
    expect(stage.wide).toBe(wide - 160);
    const [x, y] = seenAt(camera, [-stage.wide / 2, 0, 0]);
    expect([x, y].map((one) => Math.round(one * 1e6) / 1e6)).toEqual([50, high - 28]);
    const [right, top] = seenAt(camera, [stage.wide / 2, highOf(stage, 1), 0]);
    expect([right, top].map((one) => Math.round(one * 1e6) / 1e6)).toEqual([wide - 110, 26]);
  }
});

it("fits into its box in its depth as well, with one lane and with twelve", () => {
  for (const [wide, high] of SIZES) {
    for (const count of [1, 4, 12]) {
      for (const isSum of [true, false]) {
        const stage = stageFor({ wide, high }, EDGES, { count, isSum });
        const camera = cameraOf(eyeOf(stage, 0));
        const [end, back] = [stage.wide / 2, count * stage.gap];
        const seen = (
          [
            ...[-end, end].flatMap((x): Spot[] => [
              [x, 0, -stage.edge],
              [x, topOf(stage.tall, 0), -stage.edge],
              [x, 0, back],
              [x, stage.tall, back],
            ]),
          ] as readonly Spot[]
        ).map((spot) => seenAt(camera, spot));
        const [xs, ys] = [seen.map(([x]) => x), seen.map(([, y]) => y)];
        expect(Math.min(...xs)).toBeGreaterThan(-0.5);
        expect(Math.max(...xs)).toBeLessThan(wide + 0.5);
        expect(Math.min(...ys)).toBeGreaterThan(-0.5);
        expect(Math.max(...ys)).toBeLessThan(high + 0.5);
        // It takes all the room that there is, in one direction at least.
        const [across, down] = [
          (Math.max(...xs) - Math.min(...xs)) / wide,
          (Math.max(...ys) - Math.min(...ys)) / high,
        ];
        expect(Math.max(across, down)).toBeGreaterThan(0.6);
        // Now is nearer than what was, and each lane is above the one before it.
        const at = (x: number, z: number) => seenAt(camera, [x, 0, z]);
        expect(at(end, 0)[1]).toBeGreaterThan(at(-end, 0)[1]);
        expect(at(end, 0)[1]).toBeGreaterThan(at(end, stage.gap)[1]);
      }
    }
  }
});

it("is the same in every size, only larger", () => {
  const edges = (by: number): Edges => ({
    left: 50 * by,
    right: 110 * by,
    top: 26 * by,
    bottom: 28 * by,
    wall: 74 * by,
    half: 27 * by,
  });
  const [one, two] = [1, 2].map((by) =>
    stageFor({ wide: 700 * by, high: 380 * by }, edges(by), { count: 4, isSum: true }),
  ) as [ReturnType<typeof stageFor>, ReturnType<typeof stageFor>];
  const [small, large] = [cameraOf(eyeOf(one, 0)), cameraOf(eyeOf(two, 0))];
  for (const [x, y, z] of [
    [-0.5, 0, 0],
    [0.5, 0.2, 0.3],
    [0.1, 0.3, 0.6],
  ] as readonly Spot[]) {
    const [near, far] = [one, two].map(({ wide }) => [x * wide, y * wide, z * wide] as const) as [
      Spot,
      Spot,
    ];
    const [a, b] = [seenAt(small, near), seenAt(large, far)];
    expect(b[0]).toBeCloseTo(a[0] * 2, 3);
    expect(b[1]).toBeCloseTo(a[1] * 2, 3);
  }
});
