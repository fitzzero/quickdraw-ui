// On a board at rest, one letter can be there in several sizes at once: on a page, in the small pictures beside a part, and in the
// window. Each of them needs a picture of exactly its size, and while something moves, a step of its own.
import { describe, expect, it } from "vitest";
import { Places } from "#engine/places";
import { SHAPE, Shapes } from "#engine/shape";
import { Blocks, type Layer } from "#web/letters/blocks";
import { chunksOf } from "#web/letters/gl";
import { type Letters, LETTERS_TAG } from "#web/letters/letters";
import { GlyphPlanner } from "#web/letters/plan";
import { GlyphStore, RUNGS, type Want } from "#web/letters/store";
import { Table } from "#web/letters/table";

const [SIZE, STEP] = [18, 10.3];
const WINDOW = { left: 0, top: 0, right: 4000, bottom: 4000, round: 0 };
const card = new Proxy({}, { get: () => () => ({}) }) as WebGL2RenderingContext;
const box = { actualBoundingBoxLeft: 0, actualBoundingBoxRight: 9 };
const pen = new Proxy(
  {
    measureText: () => ({
      ...box,
      width: 9,
      actualBoundingBoxAscent: 14,
      actualBoundingBoxDescent: 4,
    }),
  },
  { get: (own, name) => Reflect.get(own, name) ?? (() => ({})), set: () => true },
) as unknown as CanvasRenderingContext2D;

/** What a board knows of one line with these words. */
function lettersOf(words: string): Letters {
  const style = { id: 0, cssFont: `400 ${SIZE}px sans-serif`, size: SIZE, weight: 400, lang: "" };
  const looks = { style, isColor: false, isOnWhite: true, isRtl: false };
  const glyphs = [...new Set(words)].map((text, id) => ({
    ...{ ...looks, id, text, bounds: undefined, lastExact: undefined },
    rungs: Array.from<undefined>({ length: RUNGS }),
  }));
  const units = [...words].map((letter, k) => ({
    ...{ glyph: glyphs.find(({ text }) => text === letter), dx: k * STEP },
  }));
  const runs = [{ baseOffset: 14, wide: units.length * STEP, size: SIZE, units }];
  return { glyphs, runs, density: 1 } as unknown as Letters;
}
function lineAt(x: number): Shapes {
  const shapes = new Shapes();
  const spot = { u: 0, v: 0, wide: 0, high: 0 };
  shapes.picture({ x, y: 5, wide: 200, high: 24 }, spot, 0, { ink: 0xff, isOnWhite: true });
  shapes.words[(shapes.count - 1) * SHAPE + 8] = LETTERS_TAG;
  return shapes;
}
const saysOf = ({ glyph, phase, px }: Pick<Want, "glyph" | "phase" | "px">): string =>
  `${glyph.text} ${phase} ${px.toFixed(1)}`;

function boardWith(words: string) {
  const letters = lettersOf(words);
  const store = new GlyphStore(card, pen, 1);
  const [instances, styles, boxes] = [new Table(card, 4), new Table(card, 4), new Table(card, 4)];
  const blocks = new Blocks(letters, instances, styles, boxes);
  const planner = new GlyphPlanner(letters, store, instances);
  const pages = new Map<number, Shapes>();
  /** What stands at each place of the table on the card. */
  const kept = new Map<number, string>();
  /** Each letter of a page in this scale: at which quarter of a pixel, and how large. */
  const seen = (scale: number): readonly string[] =>
    [...words].map((text, k) => {
      const quarter = Math.floor((5 + k * STEP) * scale * 4 + 0.5) & 3;
      return `${text} ${quarter} ${(SIZE * scale).toFixed(1)}`;
    });
  /** What a picture with a page in each of these scales asks for, from back to front. */
  const ask = (scales: readonly number[], movingNow = false, dir = 0): readonly Want[] => {
    const places = new Places();
    const layers = scales.map((scale, k): Layer => {
      const shapes = pages.get(scale) ?? lineAt(5);
      pages.set(scale, shapes);
      return { shapes, place: places.add(0, k * 100, scale, WINDOW, movingNow) };
    });
    store.atlas.frame++;
    store.queue.length = 0;
    const chunks = [...chunksOf(layers, blocks.of(layers))];
    planner.ensureCapacity();
    planner.queueVisible(chunks, places, 4000, 4000, { movingNow, primaryScale: 1, dir }, 5);
    return [...store.queue];
  };
  /** The same, and all of it gets made. */
  const paint = (scales: readonly number[], movingNow = false, dir = 0): readonly Want[] => {
    const asked = ask(scales, movingNow, dir);
    expect(store.work(1e9, "e1")).toBe(true);
    for (const want of asked.filter(({ rung }) => rung < 0)) {
      kept.set(want.exactAt, saysOf(want));
    }
    return asked;
  };
  /** The letters of these pages for which the card has no picture of exactly their size. */
  const missing = (scales: readonly number[]): readonly string[] => {
    const there = new Set(kept.values());
    return scales.flatMap(seen).filter((one) => !there.has(one));
  };
  return { ask, paint, seen, missing, planner, store };
}

describe("letters of a board in several sizes at once", () => {
  it("at rest, each has a picture of exactly its size from the first picture on", () => {
    const { paint, missing } = boardWith("The garden");
    // The small pictures beside a part come first, because they lie below the pages.
    const scales = [0.45, 0.5, 1, 1.3];
    const asked = paint(scales);
    expect(missing(scales)).toEqual([]);
    expect(asked.every(({ rung }) => rung < 0)).toBe(true);
    // Nothing is made twice, and then there is nothing left to do.
    expect(new Set(asked.map(saysOf)).size).toBe(asked.length);
    expect(paint(scales)).toEqual([]);
  });

  it("whatever comes and goes, no size takes the place of another one", () => {
    const { paint, missing } = boardWith("The garden of Ada and Ben");
    for (const scales of [
      [1],
      [0.45, 1],
      [1],
      [0.45, 1, 1.3],
      [0.45],
      [0.7, 1.3],
      [0.45, 0.7, 1, 1.3],
    ]) {
      paint(scales);
      expect(missing([0.45, 0.7, 1, 1.3].filter((one) => scales.includes(one)))).toEqual([]);
    }
    expect(paint([0.45, 0.7, 1, 1.3])).toEqual([]);
  });

  it("with more sizes than a letter has places, the smallest get a step that is no smaller", () => {
    const { paint, seen, missing } = boardWith("e");
    // A letter that begins on a whole pixel in each of them. So all of them want the same quarter of one.
    const scales = [0.4, 0.8, 1.2, 1.6, 2, 2.4];
    const asked = paint(scales);
    expect(missing(scales)).toEqual([0.4, 0.8].flatMap(seen));
    const steps = asked.filter(({ rung }) => rung >= 0).map(({ px, neededPx }) => [px, neededPx]);
    expect(steps.map((sizes) => sizes.map(Math.round))).toEqual([
      [16, 14],
      [8, 7],
    ]);
    expect(paint(scales)).toEqual([]);
  });

  describe("when somebody moves the view, and a larger size comes than the four that are there", () => {
    const before = [0.4, 0.8, 1.2, 1.6];

    it("it gets the place of the smallest one that nobody sees", () => {
      const { ask, paint, missing } = boardWith("e");
      paint(before);
      // Until there was time for it, it asks again, for the same place.
      expect(ask([2])).toEqual(ask([2]));
      const asked = paint([2]);
      expect(asked.map(({ rung, px }) => [rung, px])).toEqual([[-1, 36]]);
      expect(missing([0.8, 1.2, 1.6, 2])).toEqual([]);
      expect(paint([0.8, 1.2, 1.6, 2])).toEqual([]);
    });

    it("the same letter twice needs only one place", () => {
      // 25 letters further on, one begins at the same quarter of a pixel in each of these sizes.
      const { paint, missing } = boardWith(`e${"-".repeat(24)}e`);
      paint(before);
      const asked = paint([2]);
      expect(asked.filter(({ glyph }) => glyph.text === "e").map(saysOf)).toEqual(["e 0 36.0"]);
      expect(missing([2])).toEqual([]);
      expect(paint([2])).toEqual([]);
    });

    it("whoever waits for the same place asks for it once the other one is away", () => {
      const { ask, paint } = boardWith("e");
      paint(before);
      // So close to each other, both take the same picture.
      expect(ask([2, 2.002])).toHaveLength(1);
      expect(ask([2])).toHaveLength(1);
    });

    it("a smaller one that somebody still sees keeps its place", () => {
      const { paint, missing } = boardWith("e");
      paint(before);
      const seen = [0.4, 1.2, 1.6, 2];
      expect(paint(seen).map(({ rung }) => rung)).toEqual([-1]);
      expect(missing(seen)).toEqual([]);
      expect(paint(seen)).toEqual([]);
    });

    it("if all of them are seen, the smallest gets a step in the same picture", () => {
      const { paint, missing, seen } = boardWith("e");
      paint(before);
      paint(before);
      const all = [...before, 2];
      expect(paint(all).map(({ rung, px }) => [rung, px])).toEqual([
        [-1, 36],
        [2, 8],
      ]);
      expect(missing(all)).toEqual(seen(0.4));
      expect(paint(all)).toEqual([]);
    });

    it("whichever had to go gets a step when it comes back", () => {
      const { paint } = boardWith("e");
      paint(before);
      paint([2]);
      expect(paint([0.4]).map(({ px }) => px)).toEqual([8]);
      expect(paint([0.4])).toEqual([]);
    });
  });

  describe("a letter too large for a sheet", () => {
    // 18 pixels of ink for a letter of 18, and a sheet has room for 696.
    const huge = 39;

    it("gets a step at once, takes no place, and then nothing is left to do", () => {
      const { paint, store } = boardWith("e");
      paint([0.4, 0.8, 1.2, 1.6]);
      const { epoch } = store.atlas;
      expect(paint([huge]).map(({ rung }) => rung)).toEqual([RUNGS - 1]);
      for (let k = 0; k < 6; k++) {
        expect(paint([huge])).toEqual([]);
      }
      expect(store.atlas.epoch).toBe(epoch);
      expect(paint([0.4, 0.8, 1.2, 1.6])).toEqual([]);
    });

    it("comes to an end, also with too little time for all of them in one picture", () => {
      const { ask, store } = boardWith("abcdefgh");
      let pictures = 0;
      while (ask([huge]).length > 0 && pictures < 40) {
        store.work(0, "e1");
        pictures++;
      }
      expect(pictures).toBeLessThanOrEqual(8);
      expect(ask([huge])).toEqual([]);
    });
  });

  it("a step that one size wants soon and another one now is needed now", () => {
    const { ask, planner } = boardWith("e");
    const stepsOf = (scales: readonly number[]) =>
      ask(scales, true, -1).map(({ px, priority, neededPx }) => [
        px,
        priority,
        Math.round(neededPx),
      ]);
    expect(stepsOf([0.95])).toEqual([
      [32, 0, 17],
      [16, 1, 17],
    ]);
    planner.countBacklog();
    expect(planner.blankCount).toBe(1);
    const both = stepsOf([0.6, 0.95]);
    expect(both.slice(0, 2)).toEqual([
      [32, 0, 17],
      [16, 0, 11],
    ]);
    expect(both.filter(([, priority]) => priority === 0)).toHaveLength(2);
    planner.countBacklog();
    expect(planner.blankCount).toBe(2);
  });

  it("asks again for a step that there was no time for", () => {
    const { ask, paint } = boardWith("e");
    const scales = [0.4, 0.8, 1.2, 1.6, 2, 2.4];
    const stepsOf = (asked: readonly Want[]) =>
      asked.filter(({ rung }) => rung >= 0).map(({ px }) => px);
    expect(stepsOf(ask(scales))).toEqual([16, 8]);
    expect(stepsOf(ask(scales))).toEqual([16, 8]);
    paint(scales);
    expect(ask(scales)).toEqual([]);
  });

  it("while somebody zooms, each asks for a step of its own, and for none of them twice", () => {
    for (const dir of [-1, 0, 1]) {
      const { paint } = boardWith("The garden");
      const asked = paint([0.45, 1], true, dir).map(({ glyph, px }) => `${glyph.text} ${px}`);
      for (const letter of "The garden") {
        expect(asked).toEqual(expect.arrayContaining([`${letter} 8`, `${letter} 32`]));
      }
      expect(new Set(asked).size).toBe(asked.length);
    }
  });
});
