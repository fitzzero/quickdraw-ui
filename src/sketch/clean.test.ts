// What a sketch writes for a browser are its shapes, whatever somebody hands on in place of a number. Nothing of that gets into the
// page as HTML.
import { expect, it } from "vitest";
import { AT_REST, type SketchRoom, type OwnSketch } from "#engine/sketch";
import { bones } from "#skin/bones";
import type { Pencil } from "#sketch/pencil";
import { sketch as drawnBy } from "#sketch/sketch";
import { inside } from "#sketch/fixture";

const sketch = inside(drawnBy);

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
  const drawnWith = ({ beam, box, line, sheet, again }: Drawn & { again: readonly unknown[] }) =>
    sketch("", (pen) => {
      const own = pen as unknown as Record<keyof Pencil, (...what: readonly unknown[]) => void>;
      own.box(...box);
      own.beam(...beam);
      own.line(...line);
      own.sheet(...sheet);
      own.beam(...again);
    });
  expect(expectClean({ ...all, again: dot }, drawnWith)).toBeGreaterThan(200);
});
