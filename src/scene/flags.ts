// The names in a scene: which things have one right now, where it stands, and how it comes. A name that has to go elsewhere is gone
// where it was, and comes where it is. So two names never lie over each other, not even on their way.
import type { Id } from "#engine/list";
import type { Point, Rect, Spot } from "#engine/shape";
import type { Placing, SketchRoom } from "#engine/sketch";
import { type Eye, LENS, seenAt, upOf } from "#scene/eye";
import type { SceneOptions } from "#scene/given";
import { type Asked, type Placed, placesFor } from "#scene/names";
import type { Laid } from "#scene/plots";
import type { Known, Seen } from "#scene/seen";
import { type Flag, Standing } from "#scene/tower";
import type { Color } from "#skin/skin";

/** What its boxes are called in the drawing, unless an app says something else. */
export const NAMES = { thing: "Thing", plot: "Plot" } as const;
/** So many towers have a name while nobody points at any. */
const USUAL = 4;
/** A tower that has a name keeps it until another one is so much higher. */
const KEEPS = 1.15;
/** In milliseconds: so long a name takes to come. */
const COMES = 180;
/** The line of a name is so long on the page, and so much longer with each step. */
const [LONG, STEP] = [30, 9];
/** From here on, one looks down on a line that goes up. So it goes up on the page instead. */
const STEEP = 60;

/** What somebody points at has its name, and so has what calls. While nobody points at anything, so have the highest towers. */
export function namedIn(
  all: readonly Known[],
  { named = USUAL, chosen }: Pick<SceneOptions, "named" | "chosen">,
  pointed: Id | undefined,
  has: (id: Id) => boolean,
): readonly Known[] {
  const ready = all.filter((one) => one.isReady && one.thing.name !== "");
  const highOf = (one: Known): number =>
    one instanceof Standing ? one.thing.high * (has(one.id) ? KEEPS : 1) : -1;
  const towers = ready
    .filter((one) => highOf(one) >= 0)
    .sort((one, other) => highOf(other) - highOf(one));
  return [
    ...new Set([
      ...ready.filter(({ id }) => id === pointed),
      ...ready.filter(({ id }) => id === chosen),
      ...ready.filter(({ thing }) => thing.calls),
      ...(pointed === undefined ? towers.slice(0, Math.max(0, named)) : []),
    ]),
  ];
}

interface Kept extends Flag, Pick<Placed, "step" | "isLeft" | "area"> {}
export class Flags {
  private all: ReadonlyMap<Id, Kept> = new Map();
  /** Some of them are still about to come. */
  isComing = false;

  has(id: Id): boolean {
    return this.all.has(id);
  }
  of(id: Id): Flag | undefined {
    return this.all.get(id);
  }
  /** Whose name is at this point of the page. */
  at([x, y]: Point): Id | undefined {
    for (const [id, { area }] of this.all) {
      if (x >= area.x && x <= area.x + area.wide && y >= area.y && y <= area.y + area.high) {
        return id;
      }
    }
    return undefined;
  }
  /** Brings all of these to their places. `after` is how much time has gone by since the last picture. */
  place(
    named: readonly Known[],
    { eye, camera, much, area }: Seen,
    after: number,
    {
      words = {},
      isCalm,
      sizeOf,
      place,
    }: Pick<SceneOptions, "words"> & Pick<SketchRoom, "isCalm" | "sizeOf" | "place">,
  ): void {
    const box = words.thing ?? NAMES.thing;
    const wayTo = waysIn(eye);
    const asked = named.flatMap((one): readonly Asked[] => {
      const [{ id }, size] = [one, sizeOf(box, one.id)];
      const top = one.topIn(much);
      const upTo = (step: number): Point => seenAt(camera, plus(top, wayTo(step)));
      return size ? [{ ...size, id, from: seenAt(camera, top), upTo }] : [];
    });
    const last = this.all;
    const next = new Map<Id, Kept>();
    for (const [id, { step, isLeft, at, area: own }] of placesFor(asked, area, last)) {
      const before = last.get(id);
      const isThere = before?.step === step && before.isLeft === isLeft;
      const seen = isCalm ? 1 : Math.min(1, (isThere ? before.much : 0) + after / COMES);
      next.set(id, { step, isLeft, area: own, to: wayTo(step), much: seen });
      place(box, at, { id, from: isLeft ? "right" : "left", much: seen * much });
    }
    this.all = next;
    this.isComing = [...next.values()].some((one) => one.much < 1);
  }
  /** What nobody may lie on. */
  get areas(): readonly Rect[] {
    return [...this.all.values()].map(({ area }) => area);
  }
}
const plus = ([x, y, z]: Spot, [u, v, w]: Spot): Spot => [x + u, y + v, z + w];
/**
 * Where a line goes that is so many steps long. It stays the same while somebody only leans or turns, so nothing has to be drawn
 * anew for that. How large a pixel is in the scene only counts in steps of a tenth.
 */
function waysIn(eye: Eye): (step: number) => Spot {
  const { far, lens = LENS, above } = eye;
  const isFlat = above > STEEP;
  const each = far / lens / (isFlat ? 1 : Math.cos((above * Math.PI) / 180));
  const unit = Math.exp(Math.round(Math.log(each) * 6) / 6);
  const [x, y, z] = isFlat ? upOf(eye) : [0, 1, 0];
  return (step) => {
    const long = (LONG + STEP * step) * unit;
    return [x * long, y * long, z * long];
  };
}

interface SignWords extends Pick<SceneOptions, "words">, Pick<SketchRoom, "sizeOf" | "place"> {
  /** The plots on which more stands than has room there, and the color that says so. */
  readonly full: ReadonlySet<Id>;
  readonly alarm: Color;
}
/** The name of a plot stands below its lowest corner, and beside that. Those that would lie on something aren't there. */
export function placeSigns(
  plots: readonly Laid[],
  { camera, much, area }: Seen,
  taken: readonly Rect[],
  { words = {}, sizeOf, place, full, alarm }: SignWords,
): void {
  const box = words.plot ?? NAMES.plot;
  const all = [...taken];
  for (const { plot, left, right, near, far } of plots) {
    const size = sizeOf(box, plot.id);
    if (!size || plot.name === "") {
      continue;
    }
    const [one, other] = [near, far]
      .map((z) => [left, right].map((x) => seenAt(camera, [x, 0, z])) as [Point, Point])
      .map(([a, b]) => (a[1] >= b[1] ? [a, b] : [b, a]) as [Point, Point])
      .sort(([a], [b]) => b[1] - a[1])[0] as [Point, Point];
    const isLeft = other[0] < one[0];
    const at: Point = [one[0] + (isLeft ? -5 : 5), one[1] + 5 + size.high / 2];
    const own = { ...size, x: isLeft ? at[0] - size.wide : at[0], y: at[1] - size.high / 2 };
    const isIn = own.y + own.high <= area.y + area.high + size.high && isFree(own, all);
    if (isIn) {
      all.push(own);
      const how: Placing = {
        ...{ id: plot.id, from: isLeft ? "right" : "left", much },
        ink: full.has(plot.id) ? alarm : undefined,
      };
      place(box, at, how);
    }
  }
}
const isFree = (own: Rect, all: readonly Rect[]): boolean =>
  !all.some(
    ({ x, y, wide, high }) =>
      own.x < x + wide + 2 && x < own.x + own.wide + 2 && own.y < y + high && y < own.y + own.high,
  );
