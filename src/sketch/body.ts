// A body as a browser draws it, for whoever has no engine. Light falls on it as in the shader (src/engine/round.ts), and an SVG can
// say that with gradients: one across each straight piece of a tube, and one around the brightest spot of a ball. What a line
// throws around itself, light or a soft shadow, is that line again and again, each time a bit thinner.
import { thinned } from "#engine/points";
import { BRIGHT, DARK, DARKEST, FALLS, REACHES, SHINES, SPOT } from "#engine/round";
import type { Point } from "#engine/shape";
import { mixColor, seenOf } from "#skin/mix";
import type { Color } from "#skin/skin";

/** A color, and how far on the way of a gradient that is. */
export type Stop = readonly [offset: number | string, ink: Color];
/** What an SVG says about a gradient: its element, where it lies, and its colors. */
export type Gradient = readonly [
  sort: string,
  about: Readonly<Record<string, string | number>>,
  stops: readonly Stop[],
];
/** A tube can be a hundred times as long as it's thick. With the two places of all other numbers, the light across it would drift off. */
const fine = (size: number): string => String(Math.round(size * 10_000) / 10_000);
/** A straight piece of a body in one color. For a ball, both ends are the same. */
export interface Piece {
  readonly from: Point;
  readonly to: Point;
  readonly ink: Color;
}
/** So far, in pixels of the page, a piece can be beside the line that it's a part of. */
const BESIDE = 0.2;
/** So different, of 255, two pieces beside each other can be, and nobody sees where they meet. */
const STEP = 8;

/** The pieces of a body, from one end to the other. `inkAt` says which color a point has, by its number. */
export function piecesOf(run: readonly Point[], inkAt: (k: number) => Color): readonly Piece[] {
  const [first = [0, 0]] = run;
  const all = thinned(run, BESIDE);
  const pieces = all.slice(1).flatMap((to, k): readonly Piece[] => {
    const from = all[k] ?? 0;
    const [start, end] = [run[from] ?? first, run[to] ?? first];
    const [ink, until] = [inkAt(from), inkAt(to)];
    const isPoint = farOf(wayOf({ from: start, to: end })) < SAME;
    const count = isPoint ? 0 : Math.max(1, Math.ceil(apart(ink, until) / STEP));
    const at = (part: number): Point => [
      start[0] + (end[0] - start[0]) * part,
      start[1] + (end[1] - start[1]) * part,
    ];
    return Array.from({ length: count }, (_, n) => ({
      ...{ from: at(n / count), to: at((n + 1) / count) },
      ink: mixColor(ink, until, (n + 0.5) / count),
    }));
  });
  return pieces.length > 0 ? pieces : [{ from: first, to: first, ink: inkAt(0) }];
}
/** Closer than this, two points are the same. */
const SAME = 0.001;
const farOf = ([x, y]: Point): number => Math.hypot(x, y);
const wayOf = ({ from, to }: Pick<Piece, "from" | "to">): Point => [
  to[0] - from[0],
  to[1] - from[1],
];
/** To the side of a way, and 1 long. */
function besideOf(way: Point): Point {
  const far = farOf(way) || 1;
  return [-way[1] / far, way[0] / far];
}
const lightsOf = (ink: Color): readonly number[] => [24, 16, 8].map((by) => (ink >>> by) & 255);
/** How far two colors are from each other in the one of their lights in which that's the most. */
function apart(one: Color, other: Color): number {
  const its = lightsOf(other);
  return Math.max(...lightsOf(one).map((light, k) => Math.abs(light - (its[k] ?? 0))));
}

/** At a sharp bend, the corner of a piece would be far away. So many times as far as at a straight one it can be. */
const SHARP = 4;
/**
 * The corners of each piece, when a body is so wide to both sides. Two of them meet on the line that halves their angle, as the
 * engine has it. The first one and the last one go on for as far as a round end does.
 */
export function cornersOf(pieces: readonly Piece[], half: number): readonly (readonly Point[])[] {
  const sides = pieces.map((piece) => besideOf(wayOf(piece)));
  /** From the point where a piece begins to its corner there, or from the end of the last one. */
  const cornerAt = (k: number): Point => {
    const [own, last] = [sides[k] ?? sides[k - 1], sides[k - 1] ?? sides[k]] as [Point, Point];
    const [x, y] = [own[0] + last[0], own[1] + last[1]];
    const far = farOf([x, y]) || 1;
    const by = half * Math.min(SHARP, far / Math.max(SAME, x * own[0] + y * own[1]));
    return [(x / far) * by, (y / far) * by];
  };
  return pieces.map(({ from, to }, k) => {
    const [[x, y], [u, v]] = [cornerAt(k), cornerAt(k + 1)];
    const [across = 0, down = 0] = sides[k] ?? [];
    // Along its way, that's to the side of its side.
    const [start, end] = [k === 0 ? half : 0, k === pieces.length - 1 ? half : 0];
    const [left, top] = [from[0] - down * start, from[1] + across * start];
    const [right, bottom] = [to[0] + down * end, to[1] - across * end];
    return [
      [left + x, top + y],
      [right + u, bottom + v],
      [right - u, bottom - v],
      [left - x, top - y],
    ];
  });
}

/** So many steps a gradient has. Between two of them, a browser goes straight from one color to the next. */
const STEPS = 12;
const steps = (inkAt: (part: number) => Color): readonly Stop[] =>
  Array.from({ length: STEPS + 1 }, (_, k) => [fine(k / STEPS), inkAt(k / STEPS)]);
/** This color, so far from the brightest spot. */
function litAt(ink: Color, far: number, deep: number): Color {
  const lit = 1 + (Math.max(BRIGHT - FALLS * far ** 2, DARK) - 1) * deep;
  const shine = SHINES * deep * Math.max(0, 1 - (far / REACHES) ** 2) ** 2;
  const [red = 0, green = 0, blue = 0] = lightsOf(ink).map((light) =>
    Math.round(Math.min(255, light * lit + 255 * shine)),
  );
  return ((red << 24) | (green << 16) | (blue << 8) | seenOf(ink)) >>> 0;
}
/** From the brightest spot of a ball to the point that is furthest from it. */
const FURTHEST = 1 + farOf(SPOT);
/** The light that falls on a piece of a body, when that is so wide to both sides. */
export function lightOn({ from, to, ink }: Piece, half: number, deep: number): Gradient {
  const way = wayOf({ from, to });
  const gradientUnits = "userSpaceOnUse";
  if (farOf(way) < SAME) {
    const [cx, cy] = [from[0] + SPOT[0] * half, from[1] + SPOT[1] * half];
    const around = steps((part) => litAt(ink, part * FURTHEST, deep));
    return ["radialGradient", { gradientUnits, cx, cy, r: FURTHEST * half }, around];
  }
  const [x, y] = besideOf(way);
  const ends = {
    ...{ x1: fine(from[0] - x * half), y1: fine(from[1] - y * half) },
    ...{ x2: fine(from[0] + x * half), y2: fine(from[1] + y * half) },
  };
  const across = steps((part) => {
    const by = 2 * part - 1;
    return litAt(ink, farOf([x * by - SPOT[0], y * by - SPOT[1]]), deep);
  });
  return ["linearGradient", { gradientUnits, ...ends }, across];
}

/** How much a soft shadow hides where only a part of it falls. Right below what throws it, that's `most`. */
export const hides = (most: number, part: number): number =>
  1 - (1 - Math.min(DARKEST, most)) ** part;
/**
 * All light and all shadow gets weaker further away. Here, that's one line on top of the other, each a bit thinner than the one
 * before. What comes back is how wide each of them is, and how much one sees of it. The pieces of a line add up, so toward its
 * ends it has less and less to shine with. That's why each of these ends a bit earlier than the one before, too.
 */
export function ringsOf(
  run: readonly Point[],
  { glow, isLine, isLight }: { readonly glow: number; isLine: boolean; isLight: boolean },
  seenAt: (part: number) => number,
): readonly Readonly<Record<string, string | number>>[] {
  // Safari rounds each of them down once they cover something. With many, a shadow would get darker than it is.
  const count = Math.max(6, isLight ? Math.min(24, Math.ceil(glow)) : Math.min(14, glow * 0.7) | 0);
  const ways = run.slice(1).map((to, k) => wayOf({ from: run[k] ?? to, to }));
  const long = ways.reduce((sum, way) => sum + farOf(way), 0);
  // One that ends where it began has no end.
  const isRing = farOf(ways.reduce(([x, y], [u, v]): Point => [x + u, y + v], [0, 0])) < SAME;
  let seen = 0;
  return Array.from({ length: count }, (_, k) => {
    const far = 1 - (k + 0.5) / count;
    const wanted = seenAt((1 - far ** 2) ** (isLine ? 2.5 : 2));
    const own = (wanted - seen) / (1 - seen);
    seen = wanted;
    const early = isLine && !isRing ? (glow * k) / count : 0;
    const left = long - 2 * early;
    return {
      "stroke-width": 2 * glow * (1 - k / count),
      "stroke-opacity": left > 0 ? Math.round(own * 10_000) / 10_000 : 0,
      ...(early > 0 && {
        "stroke-dasharray": `${Math.max(1, left)} ${long}`,
        "stroke-dashoffset": left + long - early,
      }),
    };
  });
}
