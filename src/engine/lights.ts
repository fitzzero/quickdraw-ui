// Shapes of light and glass: what goes from point to point, what lies between two edges, and lines through many points. They
// stand on the same list as boxes, from back to front. But only whoever draws some needs this one.
import { deepOf, type Place, type Run, runsOf, stepsOf, thinned } from "#engine/points";
import {
  BEAM,
  GLOW,
  LINK,
  MORE,
  type Paint,
  pair,
  PARTS,
  type Rect,
  Shapes,
  SHEET,
} from "#engine/shape";
import { faded, mixColor } from "#skin/mix";
import type { Color } from "#skin/skin";

/** What goes from one point to another. When both are the same, it's a round dot. */
export interface Beam {
  readonly ink: Color;
  /** Its color at the other end. */
  readonly until?: Color;
  /** Below one pixel of the screen, it gets paler and not thinner. With 0, one only sees what it lights up. */
  readonly thick?: number;
  /** So far it shines. */
  readonly glow?: number;
  /** How bright that is right beside it, from 0 to 1. */
  readonly shine?: number;
  /** With 1, that's a soft shadow in its color, which hides what is below it. With 0, as without it, it's light, and only adds to that. */
  readonly covers?: number;
  /**
   * How round it is, from 0 to 1. Light from the upper left falls on it then, so a beam or a line is a tube, and a dot is a ball.
   * Without this, it's flat.
   */
  readonly deep?: number;
}
/** What lies between an upper and a lower edge. */
export interface LightSheet {
  /** Its color at the upper edge. */
  readonly ink: Color;
  /** Its color at the lower one. */
  readonly until?: Color;
  /** With 1, it's glass, and hides what is behind it as far as one sees its color. With 0, it's light, and only adds to that. */
  readonly covers?: number;
  /** How much brighter its sides are, from 0 to 1. */
  readonly edge?: number;
  /** One only sees it from its front: from there, its points go to the right, with the upper edge above the lower one. */
  readonly hasBack?: boolean;
}

/** With this bit in how far it shines, light is a piece of a longer line of light, and adds up with the others. */
const FLOWS = 0x8000;
/** With this bit beside those that say where a sheet ends, it has a back, and one sees nothing of it from there. */
const BACK = 4;
/** So bright is light right beside what shines, unless somebody says something else. */
const SHINE = 0.5;
/** So far, in pixels of the page, the light of a line may be beside it. */
const BESIDE = 0.2;
/** Of a size that has the top bit for something else. */
const inParts = (size: number): number => Math.min(FLOWS - 1, Math.round(size * PARTS));
/** From 0 to 1 in eight bits. */
const inBytes = (part: number): number => Math.round(255 * Math.max(0, Math.min(1, part)));
/** How much of light is a shadow, and how far that goes. */
const lightOf = ({ glow = 0, covers = 0 }: Beam, flows = 0): number =>
  pair(inBytes(covers), inParts(glow) | flows);
/** How thick a beam or a line is, and how round. That's 0 for one of which nobody sees anything but its light. */
function bodyOf({ thick = 1, deep = 0 }: Beam): number {
  const size = thick > 0 ? inParts(thick) : 0;
  return size > 0 ? pair(size, inBytes(deep)) : 0;
}

/**
 * A list of shapes that also has light and glass. Its points are on the page. When the list has a `camera`, they stand in space,
 * up to 2,000 pixels before or behind the middle of that.
 */
export class Lights extends Shapes {
  /** The row in the table of places that light and glass get from here on. */
  place = 0;
  override box(rect: Rect, paint: Partial<Paint> & Pick<Paint, "fill">): void {
    super.box(rect, { place: this.place, ...paint });
  }
  /** Light from one point to another, and on it a line with round ends. */
  beam(from: Place, to: Place, beam: Beam): void {
    const { ink, until = ink, glow = 0, shine = SHINE } = beam;
    if (glow > 0) {
      const at = this.go(from, to, GLOW);
      this.say(at, faded(ink, shine), faded(until, shine), lightOf(beam));
    }
    const sizes = bodyOf(beam);
    if (sizes > 0) {
      this.say(this.go(from, to, BEAM), ink, until, sizes);
    }
  }
  /** Room for a shape with two points. Says where its numbers begin. */
  private go(from: Place, to: Place, kind: number): number {
    const at = this.next(from[0], from[1], to[0], to[1], this.place, kind);
    const [near, far] = [deepOf(from), deepOf(to)];
    if (near !== 0 || far !== 0) {
      this.words[at + 4] = pair(Math.round(near * PARTS), Math.round(far * PARTS));
    }
    return at;
  }
  /**
   * One line through all of these points, without a joint. Where there's none, it has a gap. Its color goes from its first
   * point to its last one.
   */
  line(points: readonly (Place | undefined)[], beam: Beam): void {
    const { ink, until = ink } = beam;
    for (const [first, run] of runsOf(points)) {
      const inkAt = (k: number): Color =>
        mixColor(ink, until, (first + k) / Math.max(1, points.length - 1));
      const steps = stepsOf(run);
      const [only] = run;
      if (only && steps.length === 1) {
        this.beam(only, only, { ...beam, ink: inkAt(0), until: inkAt(0) });
      } else {
        this.shines(run, inkAt, beam);
        this.links(run, steps, inkAt, beam);
      }
    }
  }
  /** Light adds up, so it has no joints anyway. And a bend that nobody sees in it needs no piece of its own. */
  private shines(run: Run<Place>[1], inkAt: (k: number) => Color, beam: Beam): void {
    const { glow = 0, shine = SHINE } = beam;
    const sizes = lightOf(beam, FLOWS);
    let from = 0;
    for (const to of glow > 0 ? thinned(run, BESIDE).slice(1) : []) {
      const at = this.go(run[from] as Place, run[to] as Place, GLOW);
      this.say(at, faded(inkAt(from), shine), faded(inkAt(to), shine), sizes);
      from = to;
    }
  }
  /**
   * Each piece of a line knows its neighbors, so at a bend every pixel belongs to only one of them. Here stand the points before
   * and after a piece. Its own two stand in the shape behind it, for its neighbor.
   */
  private links(
    run: Run<Place>[1],
    steps: readonly number[],
    inkAt: (k: number) => Color,
    beam: Beam,
  ): void {
    const sizes = bodyOf(beam);
    const last = sizes > 0 ? steps.length - 1 : -1;
    for (let n = 0; n <= last; n++) {
      const [k = 0, to = 0] = [steps[n], steps[Math.min(last, n + 1)]];
      const before = run[steps[Math.max(0, n - 1)] ?? 0] as Place;
      const at = this.go(before, run[to] as Place, n < last ? LINK : MORE);
      this.say(at, inkAt(k), inkAt(to), sizes);
    }
  }
  /**
   * All that lies between two edges, from point to point. Where one of the points is missing, it has a gap. Neighbors have
   * the same corners, so nobody sees where they meet.
   */
  sheet(upper: readonly (Place | undefined)[], lower: typeof upper, sheet: LightSheet): void {
    const { ink, until = ink, covers = 1, edge = 0, hasBack } = sheet;
    const isThere = (k: number): boolean => upper[k] !== undefined && lower[k] !== undefined;
    const says = (hasBack ? BACK : 0) | (inBytes(covers) << 8);
    for (let k = 0; k < upper.length; k++) {
      const [above, below] = [upper[k], lower[k]];
      if (above && below) {
        const goesOn = isThere(k + 1);
        const ends = (isThere(k - 1) ? 0 : 1) | (goesOn && !isThere(k + 2) ? 2 : 0);
        const at = this.go(above, below, goesOn ? SHEET : MORE);
        this.say(at, ink, until, pair(ends | says, inBytes(edge)));
      }
    }
  }
  /**
   * What a shape says beside its two points: a color for each, and two sizes. Of light, these are how much it covers and how far it
   * shines. Of a body, it's how thick that is and how round, and of a sheet, where that ends and how bright its sides are.
   */
  private say(at: number, ink: Color, until: Color, sizes: number): void {
    const { words } = this;
    words[at + 6] = sizes;
    words[at + 7] = ink;
    words[at + 8] = until;
  }
}
