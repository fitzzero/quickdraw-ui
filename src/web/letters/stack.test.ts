// From the side, everything has to be drawn from the board up, across all pages. Otherwise one would see through them.
import { expect, it } from "vitest";
import { SHAPE, Shapes } from "#engine/shape";
import type { Eye, Standing } from "#web/letters/aside";
import { Blocks, type OnTurned } from "#web/letters/blocks";
import { type Letters, LETTERS_TAG } from "#web/letters/letters";
import { below, Stack } from "#web/letters/stack";
import { Table } from "#web/letters/table";

const letters = {
  glyphs: Array.from({ length: 4 }),
  runs: [
    {
      ...{ baseOffset: 12, wide: 21, size: 14 },
      units: [0, 1, 2].map((id) => ({ glyph: { id }, dx: id * 7 })),
    },
  ],
} as unknown as Letters;

/** A graphics card that only remembers what it was told to draw. */
function newCard() {
  const drawn: { readonly from: number; readonly count: number }[] = [];
  let data: Uint32Array = new Uint32Array();
  let from = 0;
  const own = {
    bufferData: (_kind: number, next: Uint32Array) => {
      data = next;
    },
    vertexAttribIPointer: (...all: number[]) => {
      from = (all[4] ?? 0) / 8;
    },
    drawArraysInstanced: (_kind: number, _from: number, _corners: number, count: number) => {
      drawn.push({ from, count });
    },
  };
  const gl = new Proxy(own, {
    get: (target, name) => target[name as keyof typeof own] ?? (() => ({})),
  }) as unknown as WebGL2RenderingContext;
  /** What was drawn, one for each: how high it stands, and whether it's the sides of a slab. */
  const all = (): readonly (readonly [height: number, isSides: boolean, place: number])[] =>
    drawn.flatMap((draw) =>
      Array.from({ length: draw.count }, (_, k) => {
        const at = (draw.from + k) * 2;
        const [entry = 0, own2 = 0] = [data[at], data[at + 1]];
        return [own2 >> 17, entry >>> 31 === 1, own2 & 0xffff] as const;
      }),
    );
  return { gl, all, drawn };
}
const RECT = { x: 0, y: 0, wide: 40, high: 20 };
/** A page with a box in it, which holds a button, and words after that. */
function newPage(): Shapes {
  const shapes = new Shapes();
  for (const [height, thick] of [
    [8, 8],
    [30, 8],
    [58, 14],
  ] as const) {
    shapes.height = height;
    shapes.box(RECT, { place: 0, fill: 0x112233ff, thick });
  }
  shapes.height = 30;
  shapes.picture(RECT, { u: 0, v: 0, wide: 0, high: 0 }, 0, { ink: 0x445566ff });
  shapes.words[(shapes.count - 1) * SHAPE + 8] = LETTERS_TAG;
  return shapes;
}

/** As many of these pages as there are floors, in order. One begins that far above the board. */
function stackOn(...floors: readonly number[]) {
  const card = newCard();
  const [instances, styles, boxes] = [1, 1, 1].map((size) => new Table(card.gl, size)) as [
    ...[Table, Table, Table],
  ];
  const blocks = new Blocks(letters, instances, styles, boxes);
  const layers = floors.map((_, k) => ({ shapes: newPage(), place: k * 5 }));
  const pages = blocks
    .of(layers)
    .map((block, k) => ({ block, place: k * 5, floor: floors[k] ?? 0 }));
  const stack = new Stack(card.gl, instances, boxes);
  stack.of(pages, blocks.builder);
  return { ...card, stack };
}
/** Where a slab begins, or where whatever is flat lies. */
const from = (all: ReturnType<ReturnType<typeof newCard>["all"]>, floor = 0): readonly number[] =>
  all.map(([height, isSides]) => (isSides ? height - (height - floor === 58 ? 14 : 8) : height));
const inOrder = (heights: readonly number[]): readonly number[] =>
  [...heights].sort((one, two) => one - two);

it("draws from the board up, across all pages, and the sides of a slab right before what stands there", () => {
  const { all, drawn, stack } = stackOn(0, 0);
  // Something flat lies between the first two layers.
  stack.draw(below(22));
  expect(all()).toEqual([
    [8, true, 0],
    [8, true, 5],
    [8, false, 0],
    [8, false, 5],
  ]);
  stack.draw();
  expect(drawn).toHaveLength(2);
  const found = all().slice(4);
  expect(from(found)).toEqual(inOrder(from(found)));
  // Each page has two more slabs with their sides, and three letters.
  expect(found).toHaveLength(2 * (2 + 2 + 3));
});

it("draws a page below the board before anything that lies on that, and one that floats among the others", () => {
  const { all, stack } = stackOn(0, -400, 20, 9000);
  /** Of which pages the last ones are that it has drawn, and how high they are there. */
  const placesOf = (found: ReturnType<typeof all>): readonly number[] => [
    ...new Set(found.map(([, , place]) => place)),
  ];
  stack.draw(below(0));
  const deep = all();
  // Three slabs with their sides, and three letters.
  expect(deep).toHaveLength(3 + 3 + 3);
  expect(placesOf(deep)).toEqual([5]);
  expect(from(deep, -400)).toEqual([-400, -392, -378, -370, -370, -370, -370, -356, -342]);
  stack.draw();
  const others = all().slice(deep.length);
  expect(others).toHaveLength(3 * 9);
  // The second page is so near above the first one that their layers take turns. Nothing of the third one does.
  const last = others.slice(-9);
  expect(placesOf(last)).toEqual([15]);
  expect(from(last, 9000).at(-1)).toBe(9058);
  const near = others.slice(0, -9);
  const starts = near.map(([height, isSides, place]) => {
    const own = height - (place === 10 ? 20 : 0);
    return isSides ? height - (own === 58 ? 14 : 8) : height;
  });
  expect(starts).toEqual(inOrder(starts));
  expect(placesOf(near.slice(0, 6))).toEqual([0, 10]);
});

it("puts them in order again when a page moves up or down, and only then", () => {
  const { gl, drawn } = newCard();
  let writes = 0;
  const counting = new Proxy(gl, {
    get: (target, name) =>
      name === "bufferData"
        ? (...all: Parameters<WebGL2RenderingContext["bufferData"]>) => {
            writes++;
            target.bufferData(...all);
          }
        : target[name as keyof WebGL2RenderingContext],
  });
  const [instances, styles, boxes] = [1, 1, 1].map((size) => new Table(gl, size)) as [
    ...[Table, Table, Table],
  ];
  const blocks = new Blocks(letters, instances, styles, boxes);
  const [block] = blocks.of([{ shapes: newPage(), place: 0 }]);
  const stack = new Stack(counting, instances, boxes);
  for (const [floor, times] of [
    [0, 1],
    [0, 1],
    [-30, 2],
    [-30, 2],
    [0, 3],
  ] as const) {
    stack.of([{ block: block as NonNullable<typeof block>, place: 0, floor }], blocks.builder);
    expect(writes).toBe(times);
  }
  expect(drawn).toEqual([]);
});

/** One box in the place of another shape: how high its upper face is, how thick it is, and on which turned box it stands. */
type Put = readonly [height: number, thick: number, tag: number, place?: number];
/**
 * A page with a button on it, and between them a box that stands turned. That has a button as well, and another box that is
 * turned on it. The first one has a copy behind it, with a place of its own.
 */
const ALL: readonly Put[] = [
  [8, 8, 0],
  // The shade below a dialog. It's the dialog that draws it, but it lies flat below that.
  [52, 0, 1],
  [78, 8, 1, 3],
  [78, 8, 1],
  [92, 14, 1],
  [128, 8, 2],
  [142, 14, 2],
  [200, 14, 0],
];
const TURNED: readonly OnTurned[] = [
  { tag: 1, foot: 70, lift: 30, on: -1 },
  { tag: 1, places: [3, 4], foot: 70, lift: 30, on: -1 },
  { tag: 2, foot: 120, lift: 12, on: 0 },
];
const eyeOf = (name: string): Eye => ({ name }) as unknown as Eye;
const standing = (nth: number, key: number, more: Partial<Standing> = {}): Standing => ({
  ...{ layer: 0, nth, key, eye: eyeOf(`${nth}`), isBack: false, inside: [] },
  ...more,
});
function turnedPage(): Shapes {
  const shapes = new Shapes();
  for (const [height, thick, tag, place = 0] of ALL) {
    [shapes.height, shapes.tag] = [height, tag];
    shapes.box(RECT, { place, fill: 0x112233ff, thick });
  }
  // Its name stands on the edge of the turned box.
  [shapes.height, shapes.tag, shapes.isLabel] = [78, 1, true];
  shapes.box(RECT, { place: 0, fill: 0 });
  return shapes;
}
/** What it draws, one line for each time that somebody looks from elsewhere: the faces and the sides, by how high they are. */
function drawnWith(
  turned: readonly Standing[],
  keys: readonly (number | undefined)[] = [undefined],
) {
  const card = newCard();
  const [instances, styles, boxes] = [1, 1, 1].map((size) => new Table(card.gl, size)) as [
    ...[Table, Table, Table],
  ];
  const blocks = new Blocks(letters, instances, styles, boxes);
  const [block] = blocks.of([{ shapes: turnedPage(), place: 0 }]);
  const stack = new Stack(card.gl, instances, boxes);
  const page = { block: block as NonNullable<typeof block>, place: 0, floor: 0, turned: TURNED };
  stack.of([page], blocks.builder);
  const lines: string[] = ["board:"];
  let written = 0;
  const write = (): void => {
    for (const [height, isSides] of card.all().slice(written)) {
      lines.push(`${lines.pop()} ${isSides ? "sides " : ""}${height}`);
    }
    written = card.all().length;
  };
  stack.turn(eyeOf("board"), turned, (eye) => {
    write();
    lines.push(`${(eye as unknown as { name: string }).name}:`);
  });
  for (const key of keys) {
    stack.draw(key);
    write();
    lines.push(`${lines.pop()} |`);
  }
  return lines;
}

it("draws a turned box as a whole when its turn comes, from that box up, and whatever is turned on it in there", () => {
  const inner = standing(2, below(22) + 0.75);
  const found = drawnWith([standing(0, below(100), { inside: [inner] })], [below(30), undefined]);
  expect(found).toEqual([
    // The shade lies flat below the box, as far as that has risen. And nothing else is there up to here.
    "board: sides 8 8 22 |",
    // On there, heights count from its lower side. Its name comes after its upper face.
    "0: sides 8 8 8 sides 22 22",
    // The other one stands on that, and is drawn from its own lower side up.
    "2: sides 8 8 sides 22 22",
    ...["0:", "board: sides 200 200 |"],
  ]);
  // When its turn comes later than something higher, that's drawn before it.
  expect(drawnWith([standing(0, below(201))]).slice(0, 2)).toEqual([
    "board: sides 8 8 22 sides 200 200",
    "0: sides 8 8 8 sides 22 22",
  ]);
});

it("draws nothing but the slab of a box that shows its back, and none of what stands on it", () => {
  const inside = [standing(2, below(22) + 0.75)];
  expect(drawnWith([standing(0, below(100), { isBack: true, inside })])).toEqual([
    ...["board: sides 8 8 22", "0: sides 8 8", "board: sides 200 200 |"],
  ]);
});

it("puts a page in order again when somebody says which of its boxes stand turned, and only then", () => {
  const card = newCard();
  const [instances, styles, boxes] = [1, 1, 1].map((size) => new Table(card.gl, size)) as [
    ...[Table, Table, Table],
  ];
  const blocks = new Blocks(letters, instances, styles, boxes);
  const [block] = blocks.of([{ shapes: turnedPage(), place: 0 }]);
  const stack = new Stack(card.gl, instances, boxes);
  const flat = { block: block as NonNullable<typeof block>, place: 0, floor: 0 };
  const askew = { ...flat, turned: TURNED };
  /** So many entries lie flat on the board. */
  const count = (page: typeof flat): number => {
    const before = card.all().length;
    stack.of([page], blocks.builder);
    stack.turn(eyeOf("board"), [], () => {});
    stack.draw();
    return card.all().length - before;
  };
  // While nobody looks from the side, it's laid out as if nothing was turned.
  expect(stack.prepare([flat], blocks.builder, Infinity)).toBe(true);
  const [all, others] = [count(flat), count(askew)];
  expect(all).toBeGreaterThan(others);
  expect([count(flat), count(askew), count(askew)]).toEqual([all, others, others]);
});

it("draws the copy of a turned box by itself, and only what is on that", () => {
  const all = [standing(1, below(50)), standing(0, below(100))];
  expect(drawnWith(all).slice(1, 4)).toEqual([
    "1: sides 8 8",
    "board:",
    "0: sides 8 8 8 sides 22 22",
  ]);
  // One that isn't in the picture isn't drawn, and leaves no gap in what comes after it.
  expect(drawnWith([])).toEqual(["board: sides 8 8 22 sides 200 200 |"]);
});
