// What a sketch writes for a browser are its shapes, whatever somebody hands on in place of a number. Nothing of that gets into the
// page as HTML. The same goes for a chart and a scene, whose numbers mostly come from a server.
import { expect, it } from "vitest";
import { chart as chartOf } from "#chart/chart";
import type { ChartOptions } from "#chart/given";
import { AT_REST, type OwnSketch, type SketchRoom } from "#engine/sketch";
import type { SceneOptions } from "#scene/given";
import { scene as sceneOf } from "#scene/scene";
import { bones } from "#skin/bones";
import type { Pencil } from "#sketch/pencil";
import { sketch as drawnBy } from "#sketch/sketch";
import { inside } from "#sketch/fixture";

const [sketch, chart, scene] = [inside(drawnBy), inside(chartOf), inside(sceneOf)];

/** It would begin an element of its own, or an attribute, or end what it stands in. */
const WORDS = ['"><b title="', "' x='1", "<i>", "url(#a)", "&quot;", "5", "0x10", ""];
const ROOM: SketchRoom = {
  ...{ wide: 700, high: 400, time: 0, isCalm: true, isFlat: false, paper: bones.paper },
  ...AT_REST,
  rectOf: () => ({ x: 0, y: 0, wide: 700, high: 400 }),
};
const htmlOf = ({ open, table }: OwnSketch): string =>
  `${open(() => undefined).html(ROOM)}${table?.() ?? ""}`;

const TAG = /<\/?[a-zA-Z]+((?: [-:a-zA-Z0-9]+(?:="[^"<>]*")?)*)\/?>/g;
/** Every element with each thing that it says about itself, and all that stands between them. */
function madeOf(html: string): readonly [names: ReadonlySet<string>, words: string] {
  const names = [...html.matchAll(TAG)].flatMap(([tag]) => {
    const [element, ...about] = tag.replaceAll(/="[^"]*"|[<>/]/g, "").split(" ");
    return [element, ...about.map((one) => `${element} ${one}`)];
  });
  return [new Set(names.map(String)), html.replaceAll(TAG, " ")];
}
/** The same data with this in place of each number, one after another. */
function* withEach(data: unknown, word: string): Generator<unknown> {
  if (typeof data === "number") {
    yield word;
  } else if (Array.isArray(data)) {
    for (const [k, one] of data.entries()) {
      for (const other of withEach(one, word)) {
        yield data.map((own: unknown, n) => (n === k ? other : own));
      }
    }
  } else if (typeof data === "object" && data !== null) {
    for (const [name, one] of Object.entries(data)) {
      for (const other of withEach(one, word)) {
        yield { ...data, [name]: other };
      }
    }
  }
}
/** Goes through all numbers in there. Says how many that were. */
function expectClean<T>(data: T, sketchOf: (data: T) => OwnSketch): number {
  const [names, words] = madeOf(htmlOf(sketchOf(data)));
  expect(names.size).toBeGreaterThan(9);
  expect(words).not.toMatch(/[<>]/);
  let count = 0;
  for (const word of WORDS) {
    for (const other of withEach(data, word)) {
      count += 1;
      const [now, left] = madeOf(htmlOf(sketchOf(other as T)));
      const what = JSON.stringify(other).slice(0, 300);
      expect(left, what).not.toMatch(/[<>]/);
      const others = [...now].filter((name) => !names.has(name));
      expect(others, what).toEqual([]);
    }
  }
  return count;
}

type Drawn = { readonly [N in keyof Pencil]: readonly unknown[] };
it("writes all that a pencil gets as numbers and colors", () => {
  const way = [
    [0, 1],
    [40, 9],
    [90, 3],
  ];
  const below = [
    [0, 30],
    [40, 30],
    [90, 30],
  ];
  const inks = { ink: 0x336699ff, until: 0xff0000ff };
  const all: Drawn = {
    box: [
      { x: 1, y: 2, wide: 30, high: 20 },
      { fill: 0x336699ff, edge: 0xffffff80, line: 2, round: 6 },
    ],
    beam: [[1, 2], [90, 30], { ...inks, thick: 3, glow: 9, shine: 0.5 }],
    line: [way, { ...inks, thick: 3, glow: 9, shine: 0.5 }],
    sheet: [way, below, { ...inks, covers: 0.5, edge: 0.4 }],
  };
  const dot = [[5, 5], [5, 5], { ink: 0x336699ff, thick: 0, glow: 12, shine: 0.8 }];
  const [ball, tube] = [
    [[5, 5], [5, 5], { ink: 0x336699ff, thick: 9, deep: 1, glow: 12, covers: 1 }],
    [way, { ...inks, thick: 9, deep: 0.6, glow: 12, shine: 0.8, covers: 0.5 }],
  ];
  type More = Readonly<Record<"dot" | "ball" | "tube", readonly unknown[]>>;
  const drawnWith = ({ beam, box, line, sheet, ...more }: Drawn & More) =>
    sketch("", (pen) => {
      const own = pen as unknown as Record<keyof Pencil, (...what: readonly unknown[]) => void>;
      own.box(...box);
      own.beam(...beam);
      own.line(...line);
      own.sheet(...sheet);
      own.beam(...more.dot);
      own.beam(...more.ball);
      own.line(...more.tube);
    });
  expect(expectClean({ ...all, dot, ball, tube }, drawnWith)).toBeGreaterThan(300);
});

it("writes all numbers of a chart, and of a scene, as numbers", () => {
  const numbers: ChartOptions = {
    ...{ says: "Power", most: 40, unit: "kW", from: 0, step: 300 },
    lanes: ["Cranes", "Boats"].map((name, n) => ({
      ...{ id: name, name, of: Array.from({ length: 9 }, (_, k) => 3 + n + (k % 4)) },
    })),
    usual: [[1, 2, 3, 4, 5, 6, 7, 8, 9]],
    view: { at: 900, window: [300, 2400] },
  };
  expect(expectClean(numbers, chart)).toBeGreaterThan(200);
  const things: SceneOptions = {
    ...{ says: "Harbour", most: 8, named: 2, stand: { around: 30, above: 40 } },
    plots: [
      { id: "pier", name: "Pier", size: 20 },
      { id: "hall", name: "Hall", size: 9 },
    ],
    things: [
      { id: "a", name: "Crane", on: "pier", floor: 3, high: 5 },
      { id: "b", name: "Boat", on: "hall", floor: 2, high: 2, calls: true },
      {
        id: "c",
        name: "Rope",
        on: "pier",
        thick: 2,
        glow: 4,
        through: [
          [0, 0.5, 0.5],
          [1, 0.5, 0.5],
        ],
      },
      {
        id: "d",
        name: "Gate",
        upper: [
          [0, 0.4, 0],
          [1, 0.4, 0],
        ],
        lower: [
          [0, 0, 0],
          [1, 0, 0],
        ],
      },
    ],
  };
  expect(expectClean(things, scene)).toBeGreaterThan(200);
});
