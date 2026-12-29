// What stands in a scene and is no tower: a line through some points, or glass between two edges. It has an order with the towers
// as long as it doesn't go through them, and what lies flat on the floor is below all of them.
import type { Id } from "#engine/list";
import type { Point, Spot } from "#engine/shape";
import { isWire, type ScenePane, type SceneLine } from "#scene/given";
import { type Air, glassOf } from "#scene/glass";
import { Kept, type Layer } from "#scene/kept";
import type { Block } from "#scene/order";
import type { SpacePen } from "#scene/pen";
import { faded } from "#skin/mix";
import type { Color } from "#skin/skin";

/** All of its points in space. A line only has the upper ones. */
interface Points {
  readonly upper: readonly Spot[];
  readonly lower: readonly Spot[];
}
/** In milliseconds: so long it takes to come or to go. */
const COMES = 260;
/** Somebody means a line when they are so close to it, in pixels of the page. */
const CLOSE = 7;
const THICK = 1.5;
/** So much of it is left while somebody points at something else. */
const PALE = 0.4;

export class Loose {
  thing: SceneLine | ScenePane;
  isGone = false;
  /** From 0 to 1. */
  private life = 0;
  private lit = 1;
  private ink: Color;
  private points: Points;
  private readonly kept = new Kept();
  constructor(thing: SceneLine | ScenePane, ink: Color, on: (spot: Spot) => Spot) {
    [this.thing, this.ink] = [thing, ink];
    this.points = pointsOf(thing, on);
  }
  get id(): Id {
    return this.thing.id;
  }
  /** Wherever code wants it, it's there at once. So code can also move it by itself. */
  aim(thing: SceneLine | ScenePane, ink: Color, on: (spot: Spot) => Spot): void {
    [this.thing, this.ink, this.isGone] = [thing, ink, false];
    this.points = pointsOf(thing, on);
  }
  settle(isPale: boolean): void {
    [this.life, this.lit] = [this.isGone ? 0 : 1, isPale ? PALE : 1];
  }
  advance(after: number, isPale: boolean): boolean {
    const [life, lit] = [this.isGone ? 0 : 1, isPale ? PALE : 1];
    const by = after / COMES;
    const go = (from: number, to: number): number =>
      to > from ? Math.min(to, from + by) : Math.max(to, from - by);
    [this.life, this.lit] = [go(this.life, life), go(this.lit, lit)];
    return this.life !== life || this.lit !== lit;
  }
  get isOver(): boolean {
    return this.isGone && this.life === 0;
  }
  get isReady(): boolean {
    return !this.isGone;
  }
  /** All of it lies on the floor. */
  get isFlat(): boolean {
    const { upper, lower } = this.points;
    return [...upper, ...lower].every(([, y]) => y <= 0);
  }
  blockIn(much: number): Block {
    const all = [...this.points.upper, ...this.points.lower];
    const [xs, ys, zs] = [0, 1, 2].map((way) => all.map((spot) => spot[way] ?? 0)) as [
      number[],
      number[],
      number[],
    ];
    return {
      ...{ left: Math.min(...xs), right: Math.max(...xs) },
      ...{ near: Math.min(...zs), far: Math.max(...zs) },
      ...{ low: Math.min(...ys) * much, high: Math.max(...ys) * much },
    };
  }
  /** Where its name belongs: above its highest point. */
  topIn(much: number): Spot {
    const { upper } = this.points;
    const [x, y, z] = upper.reduce(
      (best, spot) => (spot[1] > best[1] ? spot : best),
      upper[0] ?? [0, 0, 0],
    );
    return [x, y * much, z];
  }
  body(air: Air, much: number): Layer {
    const { ink, life, lit, points, thing } = this;
    const seen = life * lit * much;
    return {
      ...{ kept: this.kept, of: [points, thing, ink, seen, much, air] },
      draw: (pen) => drawInto(pen, this.scaled(much), thing, { ink, seen, air }),
    };
  }
  private scaled(much: number): Points {
    const down = ([x, y, z]: Spot): Spot => [x, y * much, z];
    return { upper: this.points.upper.map(down), lower: this.points.lower.map(down) };
  }
  /** Whether somebody means it with this point of the page. `see` says where one sees a point of space there. */
  isAt(see: (spot: Spot) => Point, at: Point): boolean {
    const [upper, lower] = [this.points.upper.map(see), this.points.lower.map(see)];
    const { thing } = this;
    return isWire(thing)
      ? upper.some(
          (to, k) =>
            farFrom(at, upper[Math.max(0, k - 1)] ?? to, to) < CLOSE + (thing.thick ?? THICK) / 2,
        )
      : upper.some((to, k) => {
          const [from, below, last] = [upper[k - 1], lower[k], lower[k - 1]];
          return from && below && last ? isInside([from, to, below, last], at) : false;
        });
  }
}
function pointsOf(thing: SceneLine | ScenePane, on: (spot: Spot) => Spot): Points {
  return isWire(thing)
    ? { upper: thing.through.map(on), lower: [] }
    : { upper: thing.upper.map(on), lower: thing.lower.map(on) };
}
function drawInto(
  pen: SpacePen,
  { upper, lower }: Points,
  thing: SceneLine | ScenePane,
  { ink, seen, air }: { readonly ink: Color; readonly seen: number; readonly air: Air },
): void {
  const { ground, isNight } = air;
  if (isWire(thing)) {
    const { thick = THICK, glow = 0 } = thing;
    pen.line(upper, { ink: faded(ink, seen), thick, glow: isNight ? glow : 0 });
  } else {
    const own = (part: number): Color => glassOf(ground, ink, part, 0.85 * seen);
    pen.sheet(upper, lower, { ink: own(0.6), until: own(0.25), edge: isNight ? 0.5 : 0 });
  }
}
/** How far a point is from a way between two others. */
function farFrom([x, y]: Point, [a, b]: Point, [c, d]: Point): number {
  const [across, down] = [c - a, d - b];
  const long = across ** 2 + down ** 2;
  const part = long > 0 ? Math.max(0, Math.min(1, ((x - a) * across + (y - b) * down) / long)) : 0;
  return Math.hypot(x - a - across * part, y - b - down * part);
}
/** Whether it's in there, whichever way its corners go around. */
function isInside(corners: readonly Point[], [x, y]: Point): boolean {
  const sides = corners.map(([a, b], k) => {
    const [c, d] = corners[(k + 1) % corners.length] ?? [a, b];
    return Math.sign((c - a) * (y - b) - (d - b) * (x - a));
  });
  return !sides.includes(-1) || !sides.includes(1);
}
