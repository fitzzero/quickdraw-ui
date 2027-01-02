// A picture is put together, and some things in it have come toward the hand. Each of them gets a place of its own there,
// and so does everything on it: words, faces and buttons. So all of that goes along, and while a thing only leans, no
// shape on the page is made anew.
import type { Come, Hand, Mouse, Pose, Shot, Spot } from "#engine/flesh";
import { type Part, rectOf } from "#engine/given";
import type { Cell } from "#engine/page";
import { PLACE, type Places } from "#engine/places";
import { SHAPE, type Shapes } from "#engine/shape";
import { between } from "#flesh/numbers";
import { backFrom, onto, placed, stanceOf } from "#solid/lean";
import { carriesWords, type Turn, turnedBetween, turnedPose } from "#solid/turned";

/** What a hand does right now, and what isn't at rest by that. */
export interface Doing extends Pick<Hand, "mouse" | "much" | "isFlat" | "way"> {
  /** Those boxes of a part, by their numbers. */
  readonly comeOf: (part: Part) => ReadonlyMap<number, Come> | undefined;
}
/** A box that has come, how far, and where one sees it. */
export interface Posed extends Spot {
  readonly come: Come;
  readonly pose: Pose;
}
/** What a thing can stand on: the page, or another one that has come. */
interface Ground {
  /** Where one sees it, counted from the corner of the window. The page itself lies flat in there. */
  readonly pose: Pose | undefined;
  readonly light: number;
  /** 1 when it stands turned, or something does that it's on, and 2 when that's so much that its words have to lie on it. */
  readonly turned: number;
  /** The way back to where the last thing below it that stands turned would lie flat. */
  readonly back: Pose | undefined;
  /** What cuts it off lies flat in the window. These are the four sides of that. */
  readonly clip: readonly number[];
}
/** A thing that has come. */
interface Up extends Ground {
  readonly pose: Pose;
  /** How far down its middle is. By that, all of its words go equally far. */
  readonly middle: number;
  /** Its row in the table of places, once something is found that stands on it. */
  row?: number;
  /** For each place on it the one that stands for that now. */
  readonly places: Map<number, number>;
}
/** For each box of a part the thing that it is, or that it stands on. */
type Things = readonly (Up | undefined)[];
/** So far away, nothing gets cut off. */
const FAR = 100_000;
const EVERYWHERE = { left: -FAR, top: -FAR, right: FAR, bottom: FAR, round: 0 };

/** Lets everything in a picture stand out that has come toward the hand, and says what that is. */
export function raise({ shapes, places, parts }: Shot, hand: Doing): readonly Posed[] {
  const raised: Posed[] = [];
  const known = new Map<Part, Things>();
  /** The same by the places that a part has in the table. */
  const homes: Things[] = [];
  for (const [k, { part, first, home }] of parts.entries()) {
    // The rows of a list go along with whatever that is in.
    const around = home && known.get(home.part)?.[home.at];
    const come = comeIn(part, hand);
    if (around || come.length > 0) {
      const { cells } = part.list;
      const things = cells.map(() => around);
      for (const [at, [own, turn]] of come) {
        const { end, place } = cells[at] as Cell;
        const from = places.data.subarray((first + place) * PLACE);
        const [up, pose] = stand(
          { part, at, from, data: places.data, around: things[at], turn },
          own,
          hand,
        );
        things.fill(up, at, end);
        raised.push({ part, at, come: own, pose });
      }
      known.set(part, things);
      for (let place = first; place < (parts[k + 1]?.first ?? places.count); place++) {
        homes[place] = things;
      }
    }
  }
  if (known.size > 0) {
    move(shapes, places, homes);
  }
  return raised;
}

/** All in a part that isn't at rest, and by how much each of them stands turned. */
type Coming = readonly (readonly [at: number, readonly [own: Come, turn: Turn | undefined]])[];
/**
 * The outer ones come first, because what is on them goes along. On the way from another look, each goes on from how one saw it
 * there. So what lies low in only one of the two doesn't jump.
 */
function comeIn(part: Part, { comeOf, much, isFlat, way }: Doing): Coming {
  const [come, came, by] = [comeOf(part), way?.cameOf?.(part), way?.part ?? 1];
  const turned = isFlat
    ? undefined
    : turnedBetween(way?.listOf(part), part.list, by, way?.wave !== undefined);
  if (!come?.size && !came?.size && !turned?.size) {
    return [];
  }
  const own = (at: number): Come => {
    const [[rose, leaned], [rises, leans]] = [came?.get(at) ?? AT_REST, come?.get(at) ?? AT_REST];
    return [between(rose, rises * much, by), between(leaned, leans * much, by)];
  };
  const all = new Set([come, came, turned].flatMap((one) => [...(one?.keys() ?? [])]));
  return [...all]
    .filter((at) => part.isThere[at])
    .sort((one, other) => one - other)
    .map((at) => [at, [own(at), turned?.get(at)]]);
}
const AT_REST: Come = [0, 0];

interface Thing {
  readonly part: Part;
  readonly at: number;
  /** The row of the table that says where its part is. */
  readonly from: Float32Array;
  /** The whole table of places, to follow slot 10 (`around`) when flat. */
  readonly data: Float32Array;
  /** What it stands on, when that isn't the page. */
  readonly around: Ground | undefined;
  /** By how much it stands turned itself. */
  readonly turn: Turn | undefined;
}
/** What cuts off a flat place in the window, intersected with any enclosing place in slot 10. */
function clipOf(from: Float32Array, data: Float32Array): readonly number[] {
  const own = [...from.subarray(4, 8)];
  const outer = from[10] ?? 0;
  return outer > 0
    ? own.map((side, k) => (k < 2 ? Math.max : Math.min)(side, data[outer * PLACE + 4 + k] ?? 0))
    : own;
}
/** Where one sees a thing now, in the window and beside its own middle. */
function stand(
  { part, at, from, data, around, turn }: Thing,
  [rises, leans]: Come,
  { mouse }: Doing,
): readonly [Up, Pose] {
  const [left, top, , size] = from.subarray(0, 4) as unknown as Row;
  const on = around ?? {
    pose: undefined,
    light: 0,
    turned: 0,
    back: undefined,
    clip: clipOf(from, data),
  };
  const [{ wide, high, ...own }, scale] = [rectOf(part, at), Math.abs(size)];
  const [x, y] = [left + (own.x + wide / 2) * scale, top + (own.y + high / 2) * scale];
  const { thick = 0 } = (part.list.cells[at] as Cell).look;
  const near = mouse && through(on.back, mouse);
  const { pose: leaning, light } = stanceOf(
    { wide, high, thick, rises, leans },
    near && [(near[0] - x) / scale, (near[1] - y) / scale],
  );
  const pose = turn ? onto(turnedPose(turn), leaning) : leaning;
  const there = placed(pose, [x, y], scale);
  const now = on.pose ? onto(on.pose, there) : there;
  const up: Up = {
    ...on,
    ...{ pose: now, light: light + on.light, middle: y, places: new Map() },
    ...(turn && { turned: Math.max(on.turned, carriesWords(turn) ? 2 : 1), back: backFrom(now) }),
  };
  return [up, pose];
}
/** Where a part is, as the table of places says it. */
type Row = readonly [left: number, top: number, round: number, scale: number, ...clip: number[]];

/** Where the mouse would be if nothing stood turned. */
function through(back: Pose | undefined, [x, y]: Mouse): Mouse {
  if (!back) {
    return [x, y];
  }
  const [a = 1, b = 0, c = 0, d = 0, e = 1, f = 0, g = 0, h = 0, i = 1] = back;
  const by = g * x + h * y + i;
  return [(a * x + b * y + c) / by, (d * x + e * y + f) / by];
}

/** Everything that stands on a thing gets its place there. */
function move({ words, count }: Shapes, places: Places, homes: readonly Things[]): void {
  for (let at = 5; at < count * SHAPE; at += SHAPE) {
    const word = words[at] ?? 0;
    const up = homes[word & 0xffff]?.[word >>> 20];
    if (up) {
      words[at] = ((word & 0xffff0000) | placeOn(up, word & 0xffff, places)) >>> 0;
    }
  }
}
/** The place on a thing for everything that has this one. It's new for the first that asks. */
function placeOn(up: Up, place: number, places: Places): number {
  const known = up.places.get(place);
  if (known !== undefined) {
    return known;
  }
  if (up.row === undefined) {
    const { pose, light, middle, clip, turned } = up;
    up.row = places.add(0, 0, 1, EVERYWHERE);
    const cut = places.add(0, 0, 1, EVERYWHERE);
    const all = [...pose.slice(0, 3), light, ...pose.slice(3, 6), turned, ...pose.slice(6), middle];
    // Only now, because a full table gives its numbers to a larger one with the next place.
    places.data.set(all, up.row * PLACE);
    places.data.set(clip, cut * PLACE);
  }
  const own = places.add(0, 0, 1, EVERYWHERE);
  const { data } = places;
  const at = own * PLACE;
  data.copyWithin(at, place * PLACE, (place + 1) * PLACE);
  for (const [k, side] of up.clip.entries()) {
    // Only what cuts something off on the thing itself goes along with that.
    if (k < 2 ? (data[at + 4 + k] ?? 0) <= side : (data[at + 4 + k] ?? 0) >= side) {
      data[at + 4 + k] = k < 2 ? -FAR : FAR;
    }
  }
  data[at + 9] = up.row;
  // What the place around it cuts off lies on the thing as well, unless that lies flat in the window.
  const around = data[at + 10] ?? 0;
  const goesOn = around > 0 ? placeOn(up, around, places) : 0;
  // The table can be another one by now.
  places.data[at + 10] = goesOn;
  up.places.set(place, own);
  return own;
}
