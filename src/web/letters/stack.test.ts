// From the side, everything has to be drawn from the board up, across all pages. Otherwise one would see through them.
import { expect, it } from "vitest";
import { SHAPE, Shapes } from "#engine/shape";
import { Blocks } from "#web/letters/blocks";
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
