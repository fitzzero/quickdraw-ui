// What a scene looks like: towers of glass on a dark floor, or of thin color on a bright one. Whoever calls this says where all of
// it is. And none of it asks from where somebody looks, so it can stay as it is while they go around it.
import type { LightSheet } from "#engine/lights";
import type { Point, Spot } from "#engine/shape";
import type { Feet } from "#scene/order";
import type { SpacePen } from "#scene/pen";
import { colorOf, type Lab, labOf, lightOf, stepTo } from "#skin/lab";
import { faded, mixColor } from "#skin/mix";
import { alarmOf, inksFor, isDark } from "#skin/shades";
import type { Color, Paper } from "#skin/skin";

/** How a look shows glass and light. */
export interface Air {
  /** Of the words, and so of the floor. */
  readonly ink: Color;
  readonly ground: Color;
  readonly alarm: Color;
  /** Light only shines at night. */
  readonly isNight: boolean;
}
export const airOf = (paper: Paper): Air => ({
  ...{ ink: paper.ink, ground: paper.ground, alarm: alarmOf(paper) },
  isNight: isDark(paper),
});
/** One color for each kind of things. All of the same kind have the same one, wherever they stand. */
export function colorsOf(paper: Paper, kinds: readonly string[]): ReadonlyMap<string, Color> {
  const all = [...new Set(kinds)].sort();
  const inks = inksFor(paper, all);
  return new Map(all.map((kind, k) => [kind, inks[k] ?? paper.ink]));
}

/** A tower right now. */
export interface Body extends Feet {
  readonly tall: number;
  /** The same from 0 to 1, where 1 is as high as one can be. */
  readonly high: number;
  readonly ink: Color;
  /** How strong the color of its walls is, from 0 to 1. */
  readonly glow: number;
  /** The same for its roof. While somebody points at another one, there's less of it. */
  readonly lit: number;
  /** How much one sees of it. */
  readonly much: number;
  /** From 0 to 1: while it rises, the edge of its roof shines more. */
  readonly rises: number;
}
/** Its four sides, each from left to right as one sees it from outside, and how much light falls on it. */
function sidesOf({ left, right, near, far }: Feet): readonly (readonly [Point, Point, number])[] {
  return [
    [[left, near], [right, near], 1],
    [[right, near], [right, far], 0.62],
    [[right, far], [left, far], 1],
    [[left, far], [left, near], 0.62],
  ];
}
const at = ([x, z]: Point, y: number): Spot => [x, y, z];
/** The color of a page with so much of another one in it. One hardly sees through that. */
export const glassOf = (ground: Color, ink: Color, part: number, seen: number): Color =>
  faded(mixColor(ground, ink, part), seen);

/**
 * How strong the color of the lowest roof is, and of the highest one. It goes evenly from one to the other: from right above, that's all
 * by which one sees how high something is. So it's never as strong as it can be before that.
 */
const [PALE, FULL] = [0.1, 1];
export const roofOf = (
  { ground }: Pick<Air, "ground">,
  { ink, high, lit }: Pick<Body, "ink" | "high" | "lit">,
): Color => {
  const [from, to] = [ground, ink].map((color) => labOf(lightOf(color))) as [Lab, Lab];
  return colorOf(stepTo(from, to, (PALE + (FULL - PALE) * high) * lit));
};
/** One nearly doesn't see through a tower. What stands in front covers what is behind it. */
const COVERS = 0.95;
/** The upper edge of a wall is bright, and so high. */
const EDGE = 2.2;
/** At night it shines so far up and down from there, and further up while the tower rises. */
const [UP, DOWN, RISES] = [9, 14, 22];
export function drawTower(pen: SpacePen, body: Body, air: Air): void {
  const { left, right, near, far, tall, ink, glow, much } = body;
  const { ground, isNight } = air;
  const own = (part: number): Color => glassOf(ground, ink, part * glow, COVERS * much);
  for (const [from, to, light] of sidesOf(body)) {
    const inks = { ink: own(0.5 * light), until: own(0.13 * light) };
    const wall = [
      [at(from, tall), at(to, tall)],
      [at(from, 0), at(to, 0)],
    ] as const;
    pen.sheet(...wall, { ...inks, edge: isNight ? 0.5 : 0, hasBack: true });
  }
  const back = [at([left, far], tall), at([right, far], tall)] as const;
  const front = [at([left, near], tall), at([right, near], tall)] as const;
  const roof = faded(roofOf(air, body), COVERS * much);
  pen.sheet(back, front, { ink: roof, until: roof, hasBack: true });
  // One line all around says where the roof ends. Which of its edges are in front, each wall knows by itself.
  const [first] = back;
  const around = [first, front[0], front[1], back[1], first];
  pen.line(around, { ink: faded(ink, 0.55 * glow * much), thick: 1 });
  for (const [from, to] of sidesOf(body)) {
    drawEdge(pen, [from, to], body, air);
  }
}
/** One only sees it on the walls that look here. */
function drawEdge(
  pen: SpacePen,
  [from, to]: readonly [Point, Point],
  { tall, ink, glow, much, rises }: Body,
  { isNight }: Air,
): void {
  const between = (
    upper: number,
    lower: number,
    inks: Pick<LightSheet, "ink" | "until" | "covers">,
  ): void =>
    pen.sheet([at(from, upper), at(to, upper)], [at(from, lower), at(to, lower)], {
      ...inks,
      hasBack: true,
    });
  const high = Math.min(EDGE, tall);
  const own = faded(ink, glow * much);
  between(tall, tall - high, { ink: own });
  if (isNight) {
    const light = { ink: faded(own, 0.42), until: faded(ink, 0), covers: 0 };
    between(tall - high, Math.max(0, tall - DOWN), light);
    between(tall + UP + RISES * rises, tall, { ...light, ink: light.until, until: light.ink });
  }
}
/** The floor is a bit wet: what stands there shines in it. */
export function drawShade(pen: SpacePen, body: Body, { isNight }: Air): void {
  const { tall, ink, glow, much } = body;
  for (const [from, to, light] of sidesOf(body)) {
    const own = faded(ink, (isNight ? 0.13 : 0.1) * light * glow * much);
    const [upper, lower] = [0, -0.4 * tall].map((y) => [at(from, y), at(to, y)]) as [
      Spot[],
      Spot[],
    ];
    pen.sheet(upper, lower, {
      ink: own,
      until: faded(own, 0),
      covers: isNight ? 0 : 1,
      hasBack: true,
    });
  }
}
/** Where something was a short while ago. */
export function drawOutline(pen: SpacePen, body: Body): void {
  const { tall, ink, much } = body;
  const own = { ink: faded(ink, 0.5 * much) };
  for (const [from, to] of sidesOf(body)) {
    pen.beam(at(from, 0), at(to, 0), own);
    pen.beam(at(from, 0), at(from, tall * 0.5), { ...own, until: faded(ink, 0) });
  }
}
/** Around a plot that is too full, this line is as thick, and at night it shines so far. */
const [THICK, SHINES] = [2.5, 10];
/** A piece of the floor, with a thin line for each so many that have room on it. When it's too full, its edge says so. */
export function drawPlot(
  pen: SpacePen,
  feet: Feet,
  { lines, isFull }: { readonly lines: number; readonly isFull: boolean },
  { ink, ground, alarm, isNight }: Air,
  much: number,
): void {
  const { left, right, near, far } = feet;
  const [back, front] = [
    [at([left, far], 0), at([right, far], 0)],
    [at([left, near], 0), at([right, near], 0)],
  ];
  pen.sheet(back, front, {
    ink: glassOf(ground, ink, 0.05, 0.8 * much),
    until: glassOf(ground, ink, 0.12, 0.9 * much),
  });
  if (isFull) {
    // One line, or its corners would shine twice as much. It begins at the back, where nobody looks for its ends.
    const middle: Point = [(left + right) / 2, far];
    const around = [
      middle,
      [left, far],
      [left, near],
      [right, near],
      [right, far],
      middle,
    ] as const;
    const edge = { ink: faded(alarm, 0.9 * much), thick: THICK, glow: isNight ? SHINES : 0 };
    pen.line(
      around.map((spot) => at(spot, 0)),
      edge,
    );
  } else {
    for (const [from, to] of sidesOf(feet)) {
      pen.beam(at(from, 0), at(to, 0), { ink: faded(ink, 0.26 * much) });
    }
  }
  for (let k = 1; k < lines; k++) {
    const x = left + (right - left) * (k / lines);
    pen.beam(at([x, near], 0), at([x, far], 0), { ink: faded(ink, 0.07 * much) });
  }
}
/** From the middle of a roof to the name that belongs to it. */
export function drawThread(
  pen: SpacePen,
  from: Spot,
  [x, y, z]: Spot,
  { ink, much }: { readonly ink: Color; readonly much: number },
): void {
  const to: Spot = [from[0] + x, from[1] + y, from[2] + z];
  pen.beam(from, to, { ink: faded(ink, 0.5 * much) });
  pen.beam(from, from, { ink: faded(ink, much), thick: 4 });
}
/** A light on a roof, as every high house of a large city has one. `beat` says how bright it is right now. */
export function drawLight(
  pen: SpacePen,
  spot: Spot,
  { ink, beat, much }: { readonly ink: Color; readonly beat: number; readonly much: number },
  { isNight, ground }: Air,
): void {
  if (isNight) {
    const own = faded(ink, (0.25 + 0.75 * beat) * much);
    pen.beam(spot, spot, { ink: own, thick: 0, glow: 16 + 30 * beat });
    pen.beam(spot, spot, { ink: glassOf(ink, 0xffffffff, 0.75 * beat, much), thick: 4.5 + beat });
  } else {
    pen.beam(spot, spot, { ink: faded(ink, 0.3 * beat * much), thick: 9 + 9 * beat });
    pen.beam(spot, spot, { ink: faded(ground, much), thick: 9 });
    pen.beam(spot, spot, { ink: faded(ink, much), thick: 6 });
  }
}
