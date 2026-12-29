// A picture is put together, and some things in it have come toward the hand. Each of them gets a place of its own there,
// and so does everything on it: words, faces and buttons. So all of that goes along, and while a thing only leans, no
// shape on the page is made anew.
import type { Hand, Pose, Shot, Spot } from "#engine/flesh";
import { type Part, rectOf } from "#engine/given";
import type { Cell } from "#engine/page";
import { PLACE, type Places } from "#engine/places";
import { SHAPE, type Shapes } from "#engine/shape";
import { onto, placed, stanceOf } from "#solid/lean";

/** How far a box has come, in pixels of the page, and by how many degrees it leans at most. */
export type Come = readonly [rises: number, leans: number];
/** What a hand does right now, and what isn't at rest by that. */
export interface Doing extends Pick<Hand, "mouse" | "much"> {
  /** Those boxes of a part, by their numbers. */
  readonly comeOf: (part: Part) => ReadonlyMap<number, Come> | undefined;
}
/** A box that has come, and where one sees it. */
export interface Posed extends Spot {
  readonly pose: Pose;
}
/** A thing that has come, where one sees it in the window. */
interface Up {
  /** Counted from the corner of the window. */
  readonly pose: Pose;
  readonly light: number;
  /** How far down its middle is. By that, all of its words go equally far. */
  readonly middle: number;
  /** What cuts it off lies flat in the window. These are the four sides of that. */
  readonly clip: readonly number[];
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
    const come = hand.comeOf(part);
    if (around || come?.size) {
      const { cells } = part.list;
      const things = cells.map(() => around);
      // The outer ones come first, because what is on them goes along.
      for (const [at, own] of [...(come ?? [])].sort(([one], [other]) => one - other)) {
        const { end, place } = cells[at] as Cell;
        const from = places.data.subarray((first + place) * PLACE);
        const [up, pose] = stand({ part, at, from, around: things[at] }, own, hand);
        things.fill(up, at, end);
        raised.push({ part, at, pose });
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

interface Thing {
  readonly part: Part;
  readonly at: number;
  /** The row of the table that says where its part is. */
  readonly from: Float32Array;
  /** What it stands on, if that has come as well. */
  readonly around: Up | undefined;
}
/** Where one sees a thing now, in the window and beside its own middle. */
function stand(
  { part, at, from, around }: Thing,
  [rises, leans]: Come,
  { mouse, much }: Doing,
): readonly [Up, Pose] {
  const [left = 0, top = 0, , size = 1] = from;
  const [{ wide, high, ...own }, scale] = [rectOf(part, at), Math.abs(size)];
  const [x, y] = [left + (own.x + wide / 2) * scale, top + (own.y + high / 2) * scale];
  const { thick = 0 } = (part.list.cells[at] as Cell).look;
  const { pose, light } = stanceOf(
    { wide, high, thick, rises: rises * much, leans: leans * much },
    mouse && [(mouse[0] - x) / scale, (mouse[1] - y) / scale],
  );
  const there = placed(pose, [x, y], scale);
  const up: Up = {
    pose: around ? onto(around.pose, there) : there,
    light: light + (around?.light ?? 0),
    middle: y,
    clip: around?.clip ?? [...from.subarray(4, 8)],
    places: new Map(),
  };
  return [up, pose];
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
    const { pose, light, middle, clip } = up;
    up.row = places.add(0, 0, 1, EVERYWHERE);
    const cut = places.add(0, 0, 1, EVERYWHERE);
    const all = [...pose.slice(0, 3), light, ...pose.slice(3, 6), 0, ...pose.slice(6), middle];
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
    if (data[at + 4 + k] === side) {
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
