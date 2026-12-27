// The way from one skin to another. What one saw and what one is going to see are two lists of shapes, and each
// shape says to which box it belongs. So every box glides from its place to its new one, with all that it looks like.
// Its words change over in the middle, and quickly: from dark to light everything meets at gray, and words that
// went along would be gone there.
import type { Change, Shot } from "#engine/flesh";
import type { Part } from "#engine/given";
import { PLACE, Places } from "#engine/places";
import { CROSSED, type Rect, SHAPE, Shapes } from "#engine/shape";
import {
  between,
  faded,
  FADED,
  fadedBox,
  GROUND,
  isBox,
  kindOf,
  mix,
  mixColor,
  MORE,
  put,
  read,
  RICH,
} from "#flesh/numbers";

/** So long it takes, in milliseconds. */
export const WAY = 300;
/** Slow at both ends. */
const ease = (part: number): number => part * part * (3 - 2 * part);
/** Between these parts of the way, words change over. */
const [SOON, LATE] = [0.35, 0.65];
const comingIn = (part: number): number => Math.min(1, Math.max(0, (part - SOON) / (LATE - SOON)));
/** Two lines that say the same are about as wide for their height. Others aren't pulled into one shape. */
const ALIKE = 1.7;

/** The shapes of one box, in the order in which they're drawn. */
interface Own {
  readonly boxes: number[];
  readonly words: number[];
}
/** All of them in one picture: by the part of the page, and by the number of the box in it. */
class Index {
  readonly shot: Shot;
  private readonly parts = new Map<Part, Own[]>();
  /** The part that a place belongs to, and where that begins. */
  private readonly homes: Shot["parts"][number][] = [];
  constructor(shot: Shot) {
    this.shot = shot;
    const { shapes, places, parts } = shot;
    for (const [k, home] of parts.entries()) {
      const end = parts[k + 1]?.first ?? places.count;
      for (let at = home.first; at < end; at++) {
        this.homes[at] = home;
      }
      this.parts.set(home.part, []);
    }
    for (let shape = 0; shape < shapes.count; shape++) {
      const kind = kindOf(shapes, shape);
      if (kind !== MORE) {
        const own = this.ownOf(shape);
        (isBox(kind) ? own.boxes : own.words).push(shape);
      }
    }
  }
  homeOf(place: number): Shot["parts"][number] {
    return this.homes[place] as Shot["parts"][number];
  }
  firstOf(part: Part): number | undefined {
    return this.shot.parts.find((one) => one.part === part)?.first;
  }
  ownOf(shape: number): Own {
    const at = numberOf(this.shot.shapes, shape);
    const all = this.parts.get(this.homeOf(placeOf(this.shot.shapes, shape)).part) ?? [];
    return (all[at] ??= { boxes: [], words: [] });
  }
  find(part: Part, at: number): Own | undefined {
    return this.parts.get(part)?.[at];
  }
  /** Where a box itself stands. A name or the shade of a dialog can come with it. */
  anchorOf({ boxes }: Own): Rect | undefined {
    const { shapes } = this.shot;
    const own = boxes.find((shape) => [RICH, CROSSED].includes(kindOf(shapes, shape))) ?? boxes[0];
    return own === undefined ? undefined : rectOf(shapes, own);
  }
}
const placeOf = ({ words }: Shapes, shape: number): number =>
  (words[shape * SHAPE + 5] ?? 0) & 0xffff;
const numberOf = ({ words }: Shapes, shape: number): number =>
  (words[shape * SHAPE + 5] ?? 0) >>> 20;
function rectOf({ floats }: Shapes, shape: number): Rect {
  const [x = 0, y = 0, wide = 0, high = 0] = floats.subarray(shape * SHAPE, shape * SHAPE + 4);
  return { x, y, wide, high };
}
const rectBetween = (from: Rect, to: Rect, part: number): Rect => ({
  x: between(from.x, to.x, part),
  y: between(from.y, to.y, part),
  wide: between(from.wide, to.wide, part),
  high: between(from.high, to.high, part),
});
/** Something that goes along with its box. */
const along = (one: Rect, from: Rect | undefined, to: Rect | undefined): Rect => ({
  ...one,
  x: one.x + (to?.x ?? 0) - (from?.x ?? 0),
  y: one.y + (to?.y ?? 0) - (from?.y ?? 0),
});

export class Way implements Change {
  private readonly from: Index;
  private readonly now = { shapes: new Shapes(256), places: new Places() };
  private start: number | undefined;
  /** It keeps a copy: whoever drew that picture goes on with the same lists. */
  constructor({ shapes, places, parts }: Shot) {
    const kept = { shapes: new Shapes(shapes.count), places: new Places(), parts: [...parts] };
    kept.shapes.copy(shapes, 0, shapes.count, 0);
    kept.places.data = places.data.slice();
    kept.places.count = places.count;
    this.from = new Index(kept);
  }

  on(shot: Shot, time: number): Shot | undefined {
    this.start ??= time;
    const part = ease(Math.min(1, Math.max(0, (time - this.start) / WAY)));
    if (part === 1) {
      return undefined;
    }
    const to = new Index(shot);
    this.now.shapes.clear();
    this.now.places.clear();
    for (let place = 0; place < shot.places.count; place++) {
      this.place(to, place, part);
    }
    for (let shape = 0; shape < shot.shapes.count; shape++) {
      const kind = kindOf(shot.shapes, shape);
      if (kind !== MORE) {
        this.shape(to, shape, kind, part);
      }
    }
    return { ...this.now, parts: shot.parts };
  }
  private place(to: Index, place: number, part: number): void {
    const { places } = to.shot;
    const { part: page, first } = to.homeOf(place);
    const before = this.from.firstOf(page);
    const start = before === undefined ? undefined : before + place - first;
    const rowIn = ({ data }: Places, at: number): Float32Array =>
      data.subarray(at * PLACE, (at + 1) * PLACE);
    const goal = rowIn(places, place);
    const from = start === undefined ? goal : rowIn(this.from.shot.places, start);
    const all = [...goal].map((one, k) => between(from[k] ?? one, one, part));
    const [x = 0, y = 0, round = 0, , left = 0, top = 0, right = 0, bottom = 0] = all;
    const scale = Math.abs(goal[3] ?? 1);
    this.now.places.add(x, y, scale, { left, top, right, bottom, round }, true);
  }

  private shape(to: Index, shape: number, kind: number, part: number): void {
    const { shapes } = to.shot;
    const [place, at] = [placeOf(shapes, shape), numberOf(shapes, shape)];
    const after = to.ownOf(shape);
    const before = this.from.find(to.homeOf(place).part, at);
    const [start, goal] = [before && this.from.anchorOf(before), to.anchorOf(after)];
    const anchor = start && goal ? rectBetween(start, goal, part) : goal;
    this.now.shapes.tag = at;
    if (!isBox(kind)) {
      const k = after.words.indexOf(shape);
      const twin = twinOf(before?.words, after.words, k, this.from.shot.shapes, shapes);
      const own = rectOf(shapes, shape);
      const rect = twin
        ? rectBetween(rectOf(this.from.shot.shapes, twin), own, part)
        : along(own, goal, anchor);
      if (twin && isSame(this.from.shot.shapes, twin, shapes, shape)) {
        this.word(shapes, shape, { rect, place }, 1, inkOf(this.from.shot.shapes, twin), part);
      } else {
        this.word(shapes, shape, { rect, place }, comingIn(part));
      }
      return;
    }
    const k = after.boxes.indexOf(shape);
    const own = rectOf(shapes, shape);
    const twin = before?.boxes[k];
    const numbers = read(shapes, shape);
    if (twin === undefined) {
      put(this.now.shapes, along(own, goal, anchor), place, fadedBox(numbers, part), RICH);
    } else {
      const old = this.from.shot.shapes;
      const rect = rectBetween(rectOf(old, twin), own, part);
      const mixed = mix(read(old, twin), numbers, part);
      put(this.now.shapes, rect, place, mixed, kind === GROUND ? GROUND : RICH);
      this.cross(rect, place, old, twin, 1 - part);
      this.cross(rect, place, shapes, shape, part);
    }
    if (before && k === 0) {
      this.leave(before, after, to, { start, anchor, place, part });
    }
  }
  /** The cross of a box that is a picture in the bones. */
  private cross(rect: Rect, place: number, shapes: Shapes, shape: number, part: number): void {
    if (kindOf(shapes, shape) === CROSSED) {
      const [, , , color = 0] = read(shapes, shape);
      const [line = 0, round = 0] = read(shapes, shape).slice(16);
      const edge = faded(color, part);
      this.now.shapes.box(rect, { place, fill: 0, edge, line, round, isCrossed: true });
    }
  }
  /** What only the old picture has of a box: words, and the names that the bones write. */
  private leave(
    before: Own,
    after: Own,
    to: Index,
    way: { start: Rect | undefined; anchor: Rect | undefined; place: number; part: number },
  ): void {
    const { shapes: old } = this.from.shot;
    const { start, anchor, place, part } = way;
    for (const shape of before.boxes.slice(after.boxes.length)) {
      const rect = along(rectOf(old, shape), start, anchor);
      put(this.now.shapes, rect, place, fadedBox(read(old, shape), 1 - part), RICH);
    }
    for (const [k, shape] of before.words.entries()) {
      const next = after.words[k];
      const twin = twinOf(before.words, after.words, k, old, to.shot.shapes);
      if (twin !== undefined && next !== undefined && isSame(old, shape, to.shot.shapes, next)) {
        continue;
      }
      const own = rectOf(old, shape);
      const rect =
        twin === undefined || next === undefined
          ? along(own, start, anchor)
          : rectBetween(own, rectOf(to.shot.shapes, next), part);
      this.word(old, shape, { rect, place }, 1 - comingIn(part));
    }
  }
  /** A line of words, of which one sees only a part. Where both pictures have it, its color goes along. */
  private word(
    from: Shapes,
    shape: number,
    { rect, place }: { rect: Rect; place: number },
    seen: number,
    before?: number,
    part = 1,
  ): void {
    if (seen === 0) {
      return;
    }
    const { shapes } = this.now;
    const at = shape * SHAPE;
    const [piece = 0, , size = 0, ink = 0, mask = 0] = from.words.subarray(at + 4, at + SHAPE);
    const hasColors = mask === 0;
    const kind = hasColors ? FADED : kindOf(from, shape);
    const own = hasColors ? (kindOf(from, shape) === FADED ? ink : 255) : ink;
    const to = shapes.next(rect.x, rect.y, rect.wide, rect.high, place, kind);
    shapes.words[to + 4] = piece;
    shapes.words[to + 6] = size;
    shapes.words[to + 7] = faded(before === undefined || hasColors ? own : mixColor(before, own, part), seen);
    shapes.words[to + 8] = mask;
  }
}
const inkOf = ({ words }: Shapes, shape: number): number => words[shape * SHAPE + 7] ?? 0;
/** Whether both are the very same picture of a line. */
const isSame = (one: Shapes, a: number, other: Shapes, b: number): boolean =>
  [4, 6, 8].every((k) => one.words[a * SHAPE + k] === other.words[b * SHAPE + k]);
/** The line of the other picture that says the same, as far as one can tell from outside. */
function twinOf(
  before: readonly number[] | undefined,
  after: readonly number[],
  k: number,
  old: Shapes,
  now: Shapes,
): number | undefined {
  const [from, to] = [before?.[k], after[k]];
  if (before?.length !== after.length || from === undefined || to === undefined) {
    return undefined;
  }
  const slim = ({ wide, high }: Rect): number => wide / Math.max(1, high);
  const by = slim(rectOf(old, from)) / Math.max(0.01, slim(rectOf(now, to)));
  return by < ALIKE && by > 1 / ALIKE ? from : undefined;
}
