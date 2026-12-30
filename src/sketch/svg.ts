// The pencil for whoever has no engine: the first moment of a page, paper, and a browser without a graphics card. It writes
// SVGs that look the same, as far as SVG can do that. Light only adds to what is below it there as well. In Firefox, nothing
// in an SVG does that for what is outside of it, only the SVG as a whole. So each light is one of its own.
import type { Beam, LightSheet } from "#engine/lights";
import { runsOf } from "#engine/points";
import type { Point, Rect } from "#engine/shape";
import type { SketchRoom } from "#engine/sketch";
import {
  cornersOf,
  type Gradient,
  hides,
  lightOn,
  type Piece,
  piecesOf,
  ringsOf,
  type Stop,
} from "#sketch/body";
import type { Flat, Pencil, Points } from "#sketch/pencil";
import { faded, mixColor, seenOf } from "#skin/mix";
import type { Color } from "#skin/skin";
import { css } from "#twin/color";
import { clean, DEEP } from "#twin/frame";

/** What a page can look up has a name of its own in all of it. */
let names = 0;
const nameNext = (): string => `qd-k${names++}`;
/** One pixel more or less in the third place, nobody sees. */
const short = (size: number): string => String(Math.round(size * 100) / 100);
const written = (about: Readonly<Record<string, string | number | undefined>>): string =>
  Object.entries(about)
    .map(([name, value]) =>
      value === undefined
        ? ""
        : ` ${name}="${typeof value === "number" ? short(value) : clean(String(value))}"`,
    )
    .join("");
const wayAlong = (points: readonly Point[]): string =>
  points.map(([x, y], k) => `${k === 0 ? "M" : "L"}${short(x)} ${short(y)}`).join("");
/** Between the two ends of an edge. */
function middleOf(edge: readonly Point[]): Point {
  const [[x, y], [u, v]] = [edge[0] as Point, edge.at(-1) as Point];
  return [(x + u) / 2, (y + v) / 2];
}
/**
 * Where a gradient begins and ends that goes from one edge to another. A browser draws it straight across that way, so it has to
 * stand at a right angle to the edges, however slanted those are.
 */
function wayAcross(upper: readonly Point[], lower: readonly Point[]): readonly [Point, Point] {
  const [from, to] = [middleOf(upper), middleOf(lower)];
  const alongOf = (edge: readonly Point[]): Point => {
    const [[x, y], [u, v]] = [edge[0] as Point, edge.at(-1) as Point];
    const long = Math.hypot(u - x, v - y) || 1;
    return [(u - x) / long, (v - y) / long];
  };
  const [[a, b], [c, d]] = [alongOf(upper), alongOf(lower)];
  const [x, y] = [-(b + d), a + c];
  const long = Math.hypot(x, y);
  const far = long > 0.01 ? ((to[0] - from[0]) * x + (to[1] - from[1]) * y) / long ** 2 : 0;
  return far === 0 ? [from, to] : [from, [from[0] + x * far, from[1] + y * far]];
}
const isSamePoint = ([x, y]: Point, [u, v]: Point): boolean => Math.hypot(u - x, v - y) < 0.001;

/** So wide is a slice, and there are at most so many of them. */
const [WIDE, SLICES] = [2, 160];
/** So much of their length two edges can be off from each other, and nobody sees that. */
const ALIKE = 0.2;
/** With two edges that go the same way and are about equally long, one gradient is right for all of it. */
function slicesOf(upper: readonly Point[], lower: readonly Point[]): number {
  const [[x, y], [u, v]] = [upper[0] as Point, upper.at(-1) as Point];
  const [[a, b], [c, d]] = [lower[0] as Point, lower.at(-1) as Point];
  const long = Math.max(Math.hypot(u - x, v - y), Math.hypot(c - a, d - b));
  if (upper.length === 2 && Math.hypot(u - x - c + a, v - y - d + b) <= ALIKE * long) {
    return 1;
  }
  return Math.max(1, Math.min(upper.length === 2 ? SLICES / 8 : SLICES, Math.ceil(long / WIDE)));
}
/** From its front, the corners of a sheet go around to the right. */
function isFront([a, b]: Points, [d, c]: Points): boolean {
  const around = (one: Point, middle: Point, other: Point): number =>
    (middle[0] - one[0]) * (other[1] - one[1]) - (middle[1] - one[1]) * (other[0] - one[0]);
  return a !== undefined && b && c && d ? around(a, b, d) + around(b, c, d) > 0 : false;
}
/** All points between two places on an edge, which can lie between two points as well. */
function sliceOf(edge: readonly Point[], from: number, to: number): readonly Point[] {
  const pointAt = (at: number): Point => {
    const k = Math.min(edge.length - 2, Math.floor(at));
    const [[x, y], [u, v], part] = [edge[k] as Point, edge[k + 1] as Point, at - k];
    return [x + (u - x) * part, y + (v - y) * part];
  };
  const inside = edge.slice(Math.floor(from) + 1, Math.ceil(to));
  return [pointAt(from), ...inside, pointAt(to)];
}
/** One of them lies on the other. What lies behind a page says so with this name, or its light would add to nothing. */
const LAYER = `position:absolute;inset:0;width:100%;height:100%;z-index:var(${DEEP},auto)`;
/** What is below shines through all of it, and gets brighter by it. */
const LIGHT = ";mix-blend-mode:plus-lighter";
interface Layer {
  readonly isLight: boolean;
  readonly shapes: string[];
  readonly defs: string[];
}

export class SvgPencil implements Pencil {
  private readonly layers: Layer[] = [];
  /** What the next shapes can look up. */
  private defs: string[] = [];

  box({ x, y, wide, high }: Rect, { fill, edge = 0, line = 0, round = 0 }: Flat): void {
    // SVG draws the middle of an edge along the side of a box, and ours lies inside.
    const [by, isEdged] = [line / 2, line > 0 && seenOf(edge) > 0];
    const size = { width: Math.max(0, wide - line), height: Math.max(0, high - line) };
    this.put("rect", {
      ...{ x: Number(x) + by, y: Number(y) + by, ...size, rx: Math.max(0, round - by) },
      ...{ fill: css(fill), stroke: isEdged ? css(edge) : undefined },
      "stroke-width": isEdged ? Number(line) : undefined,
    });
  }
  beam(from: Point, to: Point, beam: Beam): void {
    const { ink, until = ink } = beam;
    this.way([from, to], [from, to], beam, false);
    this.body([from, to], [from, to], beam, (k) => (k === 0 ? ink : until));
  }
  line(points: Points, beam: Beam): void {
    const { ink, until = ink } = beam;
    const runs = runsOf(points);
    const all = runs.flatMap(([, run]) => run);
    const [first, last] = [all[0], all.at(-1)];
    if (first && last) {
      for (const [from, run] of runs) {
        this.way(run, [first, last], beam, true);
        this.body(run, [first, last], beam, (k) =>
          mixColor(ink, until, (from + k) / Math.max(1, points.length - 1)),
        );
      }
    }
  }
  /** What shines around a line, or its soft shadow. */
  private way(
    run: readonly Point[],
    ends: readonly [Point, Point],
    beam: Beam,
    isLine: boolean,
  ): void {
    const { ink, until = ink, glow = 0, shine = 0.5, covers = 0 } = beam;
    const [first = ends[0]] = run;
    const isDot = run.every((point) => isSamePoint(point, first));
    for (const [much, isLight] of glow > 0 ? partsOf(covers) : []) {
      /** How much one sees of a color right beside the line. */
      const ownOf = (color: Color): number => (seenOf(color) / 255) * shine * much;
      if (isDot) {
        const own = ownOf(ink);
        this.dot(first, glow, isLight, (part) =>
          faded(whole(ink), isLight ? own * part : hides(own, part)),
        );
        continue;
      }
      const most = Math.max(ownOf(ink), ownOf(until));
      // What two rings hide of what is below them isn't the sum of both. So a color of which one sees less counts for less here.
      const inRings = (color: Color): Color =>
        faded(whole(color), Math.log(1 - hides(ownOf(color), 1)) / Math.log(1 - hides(most, 1)));
      const stroke = this.along(ends, ink, until, isLight ? undefined : inRings);
      const seenAt = (part: number): number => (isLight ? shine * much * part : hides(most, part));
      const id = nameNext();
      this.defs.push(`<path${written({ id, d: wayAlong(run) })}/>`);
      const inside = ringsOf(run, { glow, isLine, isLight }, seenAt).map(
        (ring) => `<use${written({ href: `#${id}`, ...ring })}/>`,
      );
      this.put("g", { ...ROUND, stroke }, inside.join(""), isLight);
    }
  }
  /** The line itself, flat or round. */
  private body(
    run: readonly Point[],
    ends: readonly [Point, Point],
    { ink, until = ink, thick = 1, ...more }: Beam,
    inkAt: (k: number) => Color,
  ): void {
    if (!(thick > 0)) {
      return;
    }
    const [half, deep] = [thick / 2, within(more.deep)];
    const points = run.map(([x, y]): Point => [Number(x), Number(y)]);
    const light = (piece: Piece): string => this.gradient(...lightOn(piece, half, deep));
    const [first, ...others] = deep > 0 ? piecesOf(points, inkAt) : [];
    const [[cx, cy] = [0, 0]] = points;
    if (points.every((point) => isSamePoint(point, [cx, cy]))) {
      // As a line without any length, Safari would lay both of its round ends on each other. One sees that when it's see-through.
      this.put("circle", { cx, cy, r: half, fill: first ? light(first) : css(inkAt(0)) });
      return;
    }
    const line = { d: wayAlong(points), ...ROUND, "stroke-width": Number(thick) };
    if (!first || (others.length === 0 && ink === until)) {
      const stroke = first ? light(first) : this.along(ends, ink, until);
      this.put("path", { ...line, stroke });
      return;
    }
    // One sees all of its pieces only through the one line that they make. So nobody sees where two of them meet, also not where
    // a body is a bit see-through.
    const id = nameNext();
    const stroke = this.along(ends, ink | WHITE, until | WHITE);
    const all = { maskUnits: "userSpaceOnUse", x: 0, y: 0, width: "100%", height: "100%" };
    this.defs.push(`<mask${written({ id, ...all })}><path${written({ ...line, stroke })}/></mask>`);
    const pieces = [first, ...others].map((one) => ({ ...one, ink: whole(one.ink) }));
    const corners = cornersOf(pieces, half + 1);
    const inside = pieces.map((piece, k) => {
      const d = `${wayAlong(corners[k] ?? [])}Z`;
      return `<path${written({ d, fill: light(piece) })}/>`;
    });
    // Neighbors end on the same line. With soft sides, one would see through there.
    this.put("g", { mask: `url(#${id})`, "shape-rendering": "crispEdges" }, inside.join(""));
  }
  /** A point of light, or a round shadow. */
  private dot(
    [cx, cy]: Point,
    glow: number,
    isLight: boolean,
    inkAt: (part: number) => Color,
  ): void {
    const stops = Array.from(
      { length: 9 },
      (_, k): Stop => [k / 8, inkAt((1 - (k / 8) ** 2) ** 2)],
    );
    const fill = this.gradient("radialGradient", {}, stops);
    this.put("circle", { cx: Number(cx), cy: Number(cy), r: Number(glow), fill }, "", isLight);
  }
  sheet(upper: Points, lower: Points, sheet: LightSheet): void {
    const { ink, until = ink, covers = 1, edge = 0, hasBack } = sheet;
    if (hasBack && upper.length > 2) {
      // Each piece of it can look elsewhere.
      for (let k = 1; k < upper.length; k++) {
        this.sheet(upper.slice(k - 1, k + 1), lower.slice(k - 1, k + 1), { ...sheet, edge: 0 });
      }
      return;
    }
    if (hasBack && !isFront(upper, lower)) {
      return;
    }
    for (const [first, run] of runsOf(upper.map((point, k) => lower[k] && point))) {
      const below = lower.slice(first, first + run.length) as Point[];
      for (const [much, isLight] of partsOf(covers)) {
        if (run.length > 1) {
          const inside = this.areas(run, below, faded(ink, much), faded(until, much));
          this.put("g", {}, inside, isLight);
        }
      }
      if (edge > 0) {
        const d = `${wayAlong([...run, ...[...below].reverse()])}Z`;
        this.put("path", { d, fill: "none", stroke: css(faded(ink, edge)) }, "", true);
      }
    }
  }
  /**
   * Its color goes from the upper edge to the lower one, wherever those are. No gradient of SVG does that, so it's cut into
   * slices. Those of an area share one gradient, and only a sheet with four free corners has one for each.
   */
  private areas(
    upper: readonly Point[],
    lower: readonly Point[],
    ink: Color,
    until: Color,
  ): string {
    const last = upper.length - 1;
    const count = ink === until ? 1 : slicesOf(upper, lower);
    const isFree = last === 1;
    const shared = isFree
      ? ""
      : this.gradient("linearGradient", { x2: 0, y2: 1 }, [
          [0, ink],
          [1, until],
        ]);
    return Array.from({ length: count }, (_, k) => {
      const [from, to] = [(last * k) / count, (last * (k + 1)) / count];
      const [above, below] = [sliceOf(upper, from, to), sliceOf(lower, from, to)];
      const own = wayAcross(above, below);
      const fill = ink === until || isFree ? this.along(own, ink, until) : shared;
      // Neighbors end on the same line. With soft sides, one would see through there.
      const sides = count > 1 ? "crispEdges" : undefined;
      const d = `${wayAlong([...above, ...[...below].reverse()])}Z`;
      return `<path${written({ d, fill, "shape-rendering": sides })}/>`;
    }).join("");
  }

  /** A color, or two of them on the way from one point to another. When `as` changes them, it does so on their way as well. */
  private along(
    [from, to]: readonly [Point, Point],
    ink: Color,
    until: Color,
    as?: (color: Color) => Color,
  ): string {
    if (ink === until || isSamePoint(from, to)) {
      return css(as ? as(ink) : ink);
    }
    const [[x1, y1], [x2, y2]] = [from, to];
    const ends = {
      gradientUnits: "userSpaceOnUse",
      ...{ x1: Number(x1), y1: Number(y1), x2: Number(x2), y2: Number(y2) },
    };
    const inside = as ? [1, 2, 3].map((k): Stop => [k / 4, mixColor(ink, until, k / 4)]) : [];
    const stops: readonly Stop[] = [[0, ink], ...inside, [1, until]];
    const own = stops.map(([offset, color]): Stop => [offset, as ? as(color) : color]);
    return this.gradient("linearGradient", ends, own);
  }
  private gradient(...[sort, about, stops]: Gradient): string {
    const id = nameNext();
    const inside = stops.map(
      ([offset, ink]) => `<stop${written({ offset, "stop-color": css(ink) })}/>`,
    );
    this.defs.push(`<${sort}${written({ id, ...about })}>${inside.join("")}</${sort}>`);
    return `url(#${id})`;
  }
  /** All that covers what is below it can share a layer with what comes next, and light can't. */
  private put(
    tag: string,
    about: Parameters<typeof written>[0],
    inside = "",
    isLight = false,
  ): void {
    const last = this.layers.at(-1);
    const isShared = last !== undefined && !last.isLight && !isLight;
    const layer: Layer = isShared ? last : { isLight, shapes: [], defs: [] };
    if (!isShared) {
      this.layers.push(layer);
    }
    layer.defs.push(...this.defs);
    layer.shapes.push(`<${tag}${written(about)}>${inside}</${tag}>`);
    this.defs = [];
  }
  /** All of it, for a box of this size. If that has another one by then, it stretches. */
  html({ wide, high }: Pick<SketchRoom, "wide" | "high">): string {
    const box = written({
      viewBox: `0 0 ${short(wide)} ${short(high)}`,
      preserveAspectRatio: "none",
    });
    const all = this.layers.map(({ isLight, defs, shapes }) => {
      const known = defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "";
      const style = `${LAYER}${isLight ? LIGHT : ""}`;
      return `<svg aria-hidden="true"${box} style="${style}">${known}${shapes.join("")}</svg>`;
    });
    return all.join("");
  }
}
/** With this, only how much one sees of a color is left of it. */
const WHITE = 0xffffff00;
const ROUND = { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" };
/** All of a color, whatever one sees of it. */
const whole = (ink: Color): Color => (ink | 255) >>> 0;
/** What covers a bit of what is below it also adds a bit of light to that. Here, these are two shapes, one on top of the other. */
function partsOf(covers: number): readonly (readonly [much: number, isLight: boolean])[] {
  const own = within(covers);
  const all = [[own, false] as const, [1 - own, true] as const];
  return all.filter(([much]) => much > 0);
}
/** An app can hand over any number. Beyond both ends, it's the end, as in the engine. */
const within = (part = 0): number => (part > 0 ? Math.min(1, part) : 0);
