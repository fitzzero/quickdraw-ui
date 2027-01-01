// A box with flesh as a row of numbers. Halfway between two of them is one as well, so everything glides by the
// same few lines: a button under the mouse, and a whole page on its way to another skin.
import {
  BOX,
  CHECK,
  CROSSED,
  DOTTED,
  MORE,
  pair,
  type Rect,
  SHAPE,
  type Shapes,
} from "#engine/shape";
import { faded, mixColor, seenOf } from "#skin/mix";
import type { Behind, Color, Full, Run, Settled, States } from "#skin/skin";

export { SLIDE } from "#skin/slider";

/** Kinds of shapes, beside those of the engine. */
export const RICH = 10;
/** What a page lies on. */
export const GROUND = 7;
/**
 * Other colors for it, which come as a wave. In the place of a box, it says where that begins, how far it has come, and over how
 * many pixels it ends. It lies on what was there before, and only says something together with that.
 */
export const WET = 4;
/** A picture with colors of its own, on its way in or out. */
export const FADED = 8;
/** Only the shadow of the box behind it, which has light around it as well. A shape has room for one of the two. */
export const SHADE = 9;

/**
 * First the colors: three for the fill, three for the edge, the shadow, the light. Then which way fill and edge run,
 * and how far and how soft shadow and light go. Last how thick the edge is, how round the corners, and how much one sees
 * of the side. The ground has its dots where a box has its light.
 */
export type Numbers = readonly number[];
const COLORS = 8;
const [SHADOW, LIGHT] = [6, 7];
export const LINE = 16;
export const ROUND = 17;
/** How thick a box is. Below zero, one sees nothing of it but its side. In a flat look, it's always 0. */
export const THICK = 18;
/** The last number of a shape says that, in sixteenths of a pixel. Otherwise, only a board needs it. */
export const STANDS = 9;

/** Whether a box glides from one state to the next. One that nothing is said about has no way to go. */
export const canGlide = ({ hover, press, off }: States): boolean =>
  hover !== undefined || press !== undefined || (off.rises ?? 0) < 0;

const WAYS = {
  down: [0, 1],
  right: [1, 0],
  "down right": [0.5, 0.5],
  "up right": [0.5, -0.5],
} as const;
type Three = readonly [from: Color, via: Color, to: Color];
const stopsOf = (paint: Color | Run<Color>): Three =>
  typeof paint === "number" ? [paint, paint, paint] : [paint.from, flatOf(paint), paint.to];
const wayOf = (paint: Color | Run<Color>): readonly [x: number, y: number] =>
  WAYS[(typeof paint === "number" ? undefined : paint.goes) ?? "down"];
/** One color for a run, where nobody can draw more: the one in its middle. */
export const flatOf = (paint: Color | Run<Color>): Color =>
  typeof paint === "number" ? paint : (paint.via ?? mixColor(paint.from, paint.to, 0.5));

export const numbersOf = (
  { fill, edge, shadow, glow, line }: Settled,
  look: Pick<Full, "line" | "round" | "thick">,
): Numbers => [
  ...[...stopsOf(fill), ...stopsOf(edge), shadow.ink, glow.ink],
  ...[...wayOf(fill), ...wayOf(edge)],
  ...[shadow.far, shadow.soft, glow.far, glow.soft],
  ...[line ?? look.line, look.round, look.thick ?? 0],
];
/** The ground has no edge. So the two lights far behind it have the places of its colors, and it has lights when it has a line. */
export function groundOf({ fill, dots, far }: Behind<Color>): Numbers {
  const { ink = 0, every = 1, size = 0 } = dots ?? {};
  const lights = far ? [far.from, 0, far.to] : [0, 0, 0];
  const line = far ? 1 : 0;
  return [
    ...[...stopsOf(fill), ...lights, 0, ink, ...wayOf(fill)],
    ...[0, 0, 0, 0, every, size, line, 0, 0],
  ];
}
/** Where the middle of each light is, as a part of the page. */
export const FAR = [
  [0.36, 0.44],
  [0.64, 0.5],
] as const;
/** So far each of them reaches, as a part of the way from its middle to the corner that is furthest from it. */
export const FAR_REACH = 0.72;
/** How much is left of a light at a part of that way. It ends as softly as it begins. */
export const farAt = (part: number): number => (1 - part * part) ** 2;

/** A blur has nothing left after one and a half times what CSS calls it. */
export const ENDS = 1.5;
/** So far a shadow or light goes beyond its box, with one pixel to round. */
export const endOf = (far: number, soft: number): number => Math.abs(far) + soft * ENDS + 1;

/** Whether there is anything to see of a box. */
export const canSee = (all: Numbers): boolean =>
  all.slice(0, COLORS).some((color, k) => seenOf(color) > 0 && (k < 3 || k > 5 || all[LINE] !== 0));

// --- between two of them

export const between = (from: number, to: number, part: number): number =>
  from + (to - from) * part;

/** What isn't there has the size of the other one, and runs the same way. So it comes or goes, and doesn't grow. */
function like(one: Numbers, other: Numbers): Numbers {
  const all = [...one];
  const take = (...places: readonly number[]): void => {
    for (const at of places) {
      all[at] = other[at] ?? 0;
    }
  };
  const isPlain = (at: number): boolean => all[at] === all[at + 1] && all[at] === all[at + 2];
  if (isPlain(0)) {
    take(8, 9);
  }
  if (isPlain(3)) {
    take(10, 11);
  }
  if (seenOf(all[SHADOW]) === 0) {
    take(12, 13);
  }
  if (seenOf(all[LIGHT]) === 0) {
    take(14, 15);
  }
  if (all[LINE] === 0) {
    take(LINE);
    all.fill(0, 3, 6);
  }
  return all;
}
/** With `isInTurn`, a color that only one of them has is gone before the middle, or comes after it. */
export function mix(from: Numbers, to: Numbers, part: number, isInTurn = false): Numbers {
  if (part >= 1 || from === to) {
    return to;
  }
  const [a, b] = [like(from, to), like(to, from)];
  const dye = (one: Color, other: Color): Color => {
    if (isInTurn && seenOf(one) === 0) {
      return faded(other, Math.max(0, part * 2 - 1));
    }
    return isInTurn && seenOf(other) === 0
      ? faded(one, Math.max(0, 1 - part * 2))
      : mixColor(one, other, part);
  };
  return a.map((one, k) => (k < COLORS ? dye(one, b[k] ?? 0) : between(one, b[k] ?? 0, part)));
}
/** The same box, of which one sees only a part. */
export const fadedBox = (all: Numbers, part: number): Numbers =>
  all.map((one, k) => (k < COLORS ? faded(one, part) : one));

// --- as shapes

/** Sizes are kept in sixteenths of a pixel, and ways in 64ths. */
const [PARTS, STEPS] = [16, 64];
const sizes = (one = 0, other = 0): number =>
  pair(Math.round(one * PARTS), Math.round(other * PARTS));
const bytes = (all: Numbers): number =>
  all.reduce((word, way, k) => word | ((Math.round(way * STEPS) & 255) << (k * 8)), 0) >>> 0;

/** Puts a box on the list, or the ground. It takes two shapes, and four with both a shadow and light. */
export function put(shapes: Shapes, rect: Rect, place: number, all: Numbers, kind = RICH): void {
  // The ground keeps its dots where others have their light.
  const isLit = kind === GROUND || kind === WET || (kind !== SHADE && seenOf(all[LIGHT]) > 0);
  if (isLit && seenOf(all[SHADOW]) > 0) {
    put(shapes, rect, place, onlyShadow(all), SHADE);
  }
  const at = shapes.next(rect.x, rect.y, rect.wide, rect.high, place, kind);
  const more = shapes.next(0, 0, 0, 0, place, MORE);
  // The list may have moved to a larger memory by now.
  const { words } = shapes;
  const take = (from: number, end = from + 1): Numbers => all.slice(from, end);
  words[at + 4] = bytes(take(8, 12));
  words[at + 6] = sizes(all[ROUND], all[LINE]);
  words.set([...take(0), ...take(3)], at + 7);
  words.set([...take(1, 3), ...take(4, 6)], more);
  words[more + 4] = isLit ? sizes(0, all[15]) : sizes(all[12], all[13]);
  words[more + 6] = isLit ? sizes(all[14], 1) : 0;
  words.set(take(isLit ? LIGHT : SHADOW), more + 7);
  words[more + STANDS] = sizes(all[THICK]);
}
const onlyShadow = (all: Numbers): Numbers => all.map((one, k) => (k < SHADOW ? 0 : one));

const signed = (half: number): number => (half << 16) >> 16;
const halves = (word = 0): readonly [number, number] => [
  signed(word & 0xffff) / PARTS,
  // The top bit isn't part of the number: it says that an edge is dotted.
  ((word >>> 16) & (DOTTED - 1)) / PARTS,
];
/** What kind of a shape it is, without the number of its box. */
export const kindOf = ({ words }: Shapes, shape: number): number =>
  ((words[shape * SHAPE + 5] ?? 0) >>> 16) & 15;
export const isBox = (kind: number): boolean =>
  kind === RICH || kind === GROUND || kind === BOX || kind === CROSSED || kind === CHECK;
/** It belongs to the shape beside it, and says nothing by itself. */
export const isBeside = (kind: number): boolean => [MORE, SHADE, WET].includes(kind);
/** A shadow or light. */
type Around = readonly [far: number, soft: number, ink: Color];
const NOTHING: Around = [0, 0, 0];
/** What lies around the box, as this shape says it. */
function aroundOf({ words }: Shapes, shape: number): readonly [shadow: Around, light: Around] {
  const more = (shape + 1) * SHAPE;
  const [[falls, soft], [grows, isLit]] = [halves(words[more + 4]), halves(words[more + 6])];
  const ink = words[more + 7] ?? 0;
  return isLit > 0 ? [NOTHING, [grows, soft, ink]] : [[falls, soft, ink], NOTHING];
}
/** The numbers of a box that is on a list already, also of a flat one. */
export function read(shapes: Shapes, shape: number): Numbers {
  const { words } = shapes;
  const at = shape * SHAPE;
  const [round, line] = halves(words[at + 6]);
  const [fill = 0, edge = 0] = words.subarray(at + 7, at + 9);
  const kind = kindOf(shapes, shape);
  if (kind === BOX || kind === CROSSED || kind === CHECK) {
    return [fill, fill, fill, edge, edge, edge, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, line, round, 0];
  }
  const [via = 0, to = 0, edgeVia = 0, edgeTo = 0] = words.subarray(at + SHAPE, at + SHAPE + 4);
  const ways = [0, 8, 16, 24].map((by) => (((words[at + 4] ?? 0) << (24 - by)) >> 24) / STEPS);
  const [own, light] = aroundOf(shapes, shape);
  const [shadow] =
    shape > 1 && kindOf(shapes, shape - 2) === SHADE ? aroundOf(shapes, shape - 2) : [own];
  return [
    ...[fill, via, to, edge, edgeVia, edgeTo, shadow[2], light[2]],
    ...[...ways, shadow[0], shadow[1], light[0], light[1], line, round],
    halves(words[at + SHAPE + STANDS])[0],
  ];
}
