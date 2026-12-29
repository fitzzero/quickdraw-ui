// What stays on the graphics card has to be the same as if all of it were written anew.
import { describe, expect, it } from "vitest";
import { GAPS } from "#engine/shader";
import { CROSSED, DOTS, putDots, SHAPE, Shapes } from "#engine/shape";
import { Blocks, type Layer } from "#web/letters/blocks";
import type { Block } from "#web/letters/compile";
import { chunksOf, mergeSpans } from "#web/letters/gl";
import { LETTERS_TAG, type Letters } from "#web/letters/letters";
import { Table } from "#web/letters/table";

const card = new Proxy({}, { get: () => () => ({}) }) as WebGL2RenderingContext;
/** Lines with so many letters as their number says. */
const letters = {
  glyphs: Array.from({ length: 40 }),
  runs: Array.from({ length: 40 }, (_line, count) => ({
    ...{ baseOffset: 12, wide: count * 7, size: 14 },
    units: Array.from({ length: count }, (_letter, id) => ({ glyph: { id }, dx: id * 7 })),
  })),
} as unknown as Letters;

function newTables(rows: number) {
  const [instances, styles, boxes] = [rows, 4, rows].map((size) => new Table(card, size)) as [
    ...[Table, Table, Table],
  ];
  return { instances, styles, boxes, blocks: new Blocks(letters, instances, styles, boxes) };
}
const rect = (x: number) => ({ x, y: x * 2, wide: 40, high: 20 });
function addLine(shapes: Shapes, run: number, x: number, ink: number): void {
  shapes.picture(rect(x), { u: run, v: 0, wide: 0, high: 0 }, 0, { ink, isOnWhite: true });
  shapes.words[(shapes.count - 1) * SHAPE + 8] = LETTERS_TAG;
}
function boxesOf(count: number, x = 0): Shapes {
  const shapes = new Shapes();
  for (let k = 0; k < count; k++) {
    shapes.box(rect(x + k), { place: 0, fill: 0x112233ff });
  }
  return shapes;
}
const layersOf = (...all: Shapes[]): Layer[] => all.map((shapes, place) => ({ shapes, place }));

/** The numbers with which the card draws these layers, whichever piece of the tables they stand in. */
function drawnBy(tables: ReturnType<typeof newTables>, layers: readonly Layer[]): number[] {
  const { instances, styles, boxes, blocks } = tables;
  const found: number[] = [];
  const all = [...chunksOf(layers, blocks.of(layers))];
  for (const [start, count, place] of mergeSpans(all)) {
    for (let at = start * 4; at < (start + count) * 4; at += 4) {
      const [x = 0, y = 0] = [instances.f32[at], instances.f32[at + 1]];
      const [what = 0, more = 0] = [instances.u32[at + 2], instances.u32[at + 3]];
      const isBox = ((more >>> 30) & 1) === 1;
      found.push(place + (more & 0xffff), more >>> 16, x, y, isBox ? -1 : what & 0xfffff);
      const [looks, from, size] = isBox ? [boxes, what * 8, 8] : [styles, (what >>> 20) * 4, 4];
      for (let k = from; k < from + size; k++) {
        found.push(looks.u32[k] ?? 0);
      }
    }
  }
  return found;
}

describe("what stays on the graphics card", () => {
  it("writes a list once, for as long as it stays the same", () => {
    const { instances, blocks } = newTables(4);
    const [still, busy] = [boxesOf(5), boxesOf(3)];
    const [first, other] = blocks.of(layersOf(still, busy)) as [Block, Block];
    instances.u32.fill(0);
    busy.clear();
    busy.box(rect(9), { place: 0, fill: 0xff });
    const [again, changed] = blocks.of(layersOf(still, busy)) as [Block, Block];
    expect(again).toBe(first);
    // The one that has changed stays in its room, and nobody touched the one before it.
    expect(changed.room).toBe(other.room);
    expect(changed.boxCount).toBe(1);
    expect(instances.u32.slice(0, other.room.start * 4).every((word) => word === 0)).toBe(true);
    expect(instances.f32[other.room.start * 4]).toBe(9);
  });

  it("says with the kind of a box that its edge is dotted, and leaves its line as thick as it is", () => {
    const { boxes, blocks } = newTables(4);
    const shapes = new Shapes();
    const paint = { place: 0, fill: 1, edge: 2, line: 1.5, round: 7 };
    shapes.box(rect(0), { ...paint, isCrossed: true });
    shapes.box(rect(0), { ...paint, isCrossed: true, isDotted: true });
    putDots(shapes, rect(0), { place: 0, fill: 1, size: 1.2, step: 17.3 });
    blocks.of(layersOf(shapes));
    const read = [0, 8, 16].map((at) => [...boxes.f32.slice(at + 2, at + 4), boxes.u32[at + 6]]);
    expect(read).toEqual([
      [7, 1.5, CROSSED],
      [7, 1.5, CROSSED + GAPS],
      [Math.fround(1.2), Math.fround(17.3), DOTS],
    ]);
  });

  it("takes more room for a list that no longer fits in its own", () => {
    const { blocks } = newTables(4);
    const [one, two] = [boxesOf(10), boxesOf(10)];
    const [before, beside] = blocks.of(layersOf(one, two)) as [Block, Block];
    for (let k = 0; k < 100; k++) {
      one.box(rect(k), { place: 0, fill: 0xff });
    }
    const [after, still] = blocks.of(layersOf(one, two)) as [Block, Block];
    expect(after.boxCount).toBe(110);
    expect(after.room.start).toBeGreaterThanOrEqual(beside.room.start + beside.room.entries);
    expect(after.room).not.toBe(before.room);
    expect(still).toBe(beside);
  });

  it("clears whatever nobody sees before the tables grow", () => {
    const { instances, blocks } = newTables(1);
    const before = instances.size;
    // Many pages that come and go, one after the other.
    for (let k = 0; k < 40; k++) {
      expect(blocks.of(layersOf(boxesOf(100, k)))[0]?.boxCount).toBe(100);
    }
    expect(instances.size).toBe(before);
    // But if all of them can be seen, they need the room.
    const all = Array.from({ length: 12 }, (_one, k) => boxesOf(100, k));
    const found = blocks.of(layersOf(...all));
    expect(found.map(({ boxCount }) => boxCount)).toEqual(all.map(() => 100));
    expect(new Set(found.map(({ room }) => room.start)).size).toBe(12);
    expect(instances.size).toBeGreaterThan(before);
  });

  it("draws the same as if all of it were new, whatever changes", () => {
    let seed = 7;
    const dice = (sides: number): number => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % sides;
    };
    const kept = newTables(1);
    const lists = Array.from({ length: 8 }, () => new Shapes());
    for (let turn = 0; turn < 400; turn++) {
      const list = lists[dice(lists.length)] as Shapes;
      if (dice(4) > 0) {
        list.clear();
      }
      for (let k = dice(60); k > 0; k--) {
        if (dice(3) === 0) {
          addLine(list, dice(40), dice(500), [0x111111ff, 0x2255ccff, 0x99999980][dice(3)] ?? 0);
        } else {
          const [fill, round, isSoft] = [dice(1e6), dice(9), dice(5) === 0];
          list.box(rect(dice(500)), { place: dice(2), fill, round, isSoft, line: dice(3) });
        }
      }
      // Some pages leave the window and come back.
      const layers = layersOf(...lists.filter(() => dice(5) > 0));
      const [drawn, wanted] = [drawnBy(kept, layers), drawnBy(newTables(1), layers)];
      expect(drawn.length).toBe(wanted.length);
      expect(drawn.findIndex((number, at) => number !== wanted[at])).toBe(-1);
    }
  });
});
