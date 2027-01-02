// Where something stands that lies on top and belongs to another box, such as a menu at its button. It's one rule, and
// it knows only what is so right now: the engine lays out a page with it, and a page that runs gets its numbers from it,
// too (src/web/stands.ts). No browser is asked for that, because each of them stays on the side that it chose last. Only
// where nothing runs, it finds a place by itself (src/twin/beside.ts).
import type { Sits, Way } from "#bones/place";
import type { Part } from "#engine/given";
import { type Cell, scrollerOf, scrollWay, type Stand } from "#engine/page";

export { choiceKit } from "#engine/choice-kit";

/** As close as this it comes to the edge of what it lies on. Only a box that is closer takes it along. */
export const EDGE = 8;
/** Default maximum height of `<Choice>.Options`. */
export const OPTIONS_CAP = 280;
/** Two that lay out a page can be a bit apart, and still both of them have to choose the same side. */
const SLACK = 0.5;

/** A box in one direction: where it begins, and where it ends. */
type Span = readonly [from: number, to: number];
/** A box in both of them. */
export type Spans = readonly [across: Span, down: Span];
/** Two sizes, or a place: across and down. */
export type Both = readonly [across: number, down: number];

// --- the rule

/** So large it is at most in a room of this size. */
export const roomIn = (room: number): number => Math.max(0, room - EDGE * 2);
/** Whether it's at least as wide as its box: below or above that, unless the drawing says how wide it is. */
export const isAsWide = ({ size, stands, rows }: Cell): boolean =>
  // What the drawing says about the size of a list counts for each of its rows.
  (rows?.cells[0]?.size ?? size)[0] < 0 && stands?.every(({ way }) => way === 1) === true;
/** So wide it is at least, in a room of this size. */
export function leastBeside(cell: Cell, [box]: readonly Spans[], room: number): number {
  const [[from, to]] = box ?? [[0, 0]];
  return isAsWide(cell) ? Math.min(room, to - from) : 0;
}

/**
 * Its place, counted from the corner of what it lies on. `boxes` are those that it stands at, in the order of
 * `cell.stands`, and `below` is what it lies on: all of them where one sees them right now.
 */
export function placeBeside(
  { stands = [], sits }: Pick<Cell, "stands" | "sits">,
  boxes: readonly Spans[],
  own: Both,
  below: Spans,
): Both {
  const at = (way: Way): number => {
    const k = stands.findIndex((one) => one.way === way);
    const [start, end] = below[way];
    const [from, to] = (boxes[Math.max(0, k)] ?? below)[way];
    const box = [from - start, to - start] as const;
    const stand = stands[k];
    return stand
      ? beyond(stand, box, own[way], end - start)
      : inLine(sits[way], box, own[way], end - start);
  };
  return [at(0), at(1)];
}
/**
 * On the side of its box that somebody has drawn. When there's no room for that, but on the other side, it's there. And
 * when neither has enough, it comes in from the edge, over its box.
 */
function beyond({ isAfter, by }: Stand, [from, to]: Span, own: number, room: number): number {
  const [least, most] = [EDGE, room - EDGE - own];
  const [before, after] = [from - by - own, to + by];
  const [fitsBefore, fitsAfter] = [before >= least - SLACK, after <= most + SLACK];
  const goesAfter = isAfter ? fitsAfter || !fitsBefore : fitsAfter && !fitsBefore;
  return Math.max(least, Math.min(goesAfter ? after : before, most));
}
/** In line with its box. Where it would reach over the edge, it moves in until it doesn't. */
function inLine(sits: Sits, [from, to]: Span, own: number, room: number): number {
  const at = from + shift(sits, to - from - own);
  return Math.max(edgeAt(from), Math.min(at, room - edgeAt(room - to) - own));
}
const edgeAt = (room: number): number => Math.max(0, Math.min(EDGE, room));

const half = (size: number): number => Math.trunc(size * 32) / 64;
/** How much of the room that is to spare stands before a box. */
export const shift = (sits: Sits, spare: number): number =>
  sits === "middle" ? half(spare) : sits === "end" ? spare : 0;

// --- where one sees a box

/** A box by its number, in the part that it's in. */
export type Home = readonly [part: Part, at: number];
/**
 * The way to a box that something stands at, from the outside in: a list, and then the box in the row that it's open for.
 * There is none while that box isn't there.
 */
export function homesOf(part: Part, at: number, numbers: readonly number[]): readonly Home[] {
  const parts = [part, ...(part.rowsFor.get(at) ?? [])];
  const homes = numbers.flatMap((number, k): readonly Home[] => {
    const own = parts[k];
    const isThere = own?.isThere[number] && own.number >= 0 && !isAway(own, number);
    return isThere ? [[own, number]] : [];
  });
  return homes.length === numbers.length ? homes : [];
}
/** Whether a box is in something that nobody sees right now, such as a menu whose own button is scrolled away. */
export function isAway(part: Part, at: number): boolean {
  const cell = part.list.cells[at];
  return cell !== undefined && (part.away.has(at) || isAway(part, cell.up));
}
/** Says whether nobody sees something that stands at a box. */
export function setAway(part: Part, at: number, isNow: boolean): void {
  if (part.away.has(at) !== isNow) {
    part.away[isNow ? "add" : "delete"](at);
    part.moves++;
  }
}
export interface Seen {
  /** Where one sees a box right now, counted from the corner of the page. */
  readonly box: Spans;
  /** Whether one sees anything of it, or it's scrolled away. */
  readonly isSeen: boolean;
}

/** Where one sees a box right now, at the end of this way to it. `scrolledTo` says how far something is scrolled. */
export function seenAt(
  homes: readonly Home[],
  scrolledTo: (part: Part, at: number) => number,
): Seen {
  const box = spansOf(...(homes.at(-1) as Home));
  const views: Moving[] = [];
  const move = (way: Way, by: number): void => {
    for (const { [way]: span } of [box, ...views]) {
      [span[0], span[1]] = [span[0] + by, span[1] + by];
    }
  };
  for (const [k, [part, at]] of [...homes.entries()].reverse()) {
    const [row] = homes[k + 1] ?? [];
    if (row) {
      // It goes along with a row that is still on its way.
      move(0, (part.x[at] ?? 0) + row.left + (row.glide?.x ?? 0));
      move(1, (part.y[at] ?? 0) + row.top + (row.glide?.y ?? 0));
    }
    for (const scroller of scrollersOf(part, at)) {
      move(scrollWay(scroller), -scrolledTo(part, scroller.at));
      views.push(spansOf(part, scroller.at));
    }
  }
  return { box, isSeen: isInSight(box, views) };
}
/** Whether one sees anything of a box that lies in all of these. Something without a size can be in sight as well. */
export const isInSight = (box: Spans, views: readonly Spans[]): boolean =>
  ([0, 1] as const).every((way) => {
    const [from, to] = box[way];
    const start = Math.max(from, ...views.map((view) => view[way][0]));
    const end = Math.min(to, ...views.map((view) => view[way][1]));
    return end - start >= Math.min(SLACK, to - from);
  });
type Moving = readonly [across: [number, number], down: [number, number]];
function spansOf({ x, y, w, h }: Part, at: number): Moving {
  const [left = 0, top = 0, wide = 0, high = 0] = [x[at], y[at], w[at], h[at]];
  return [
    [left, left + wide],
    [top, top + high],
  ];
}
/** What a box is in that scrolls, from the inside out. */
function* scrollersOf({ list }: Part, at: number): Generator<Cell> {
  const { place } = list.cells[at] as Cell;
  for (let one = scrollerOf(list, place); one; one = scrollerOf(list, one.place)) {
    yield one;
  }
}
