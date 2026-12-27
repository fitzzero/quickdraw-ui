// What a new box does to those that were there before. Nobody wants them to move, or their words to
// break into more lines.
import { cellAt, isOnlyWords, type Laid, rectOf, saidBy } from "#board/lay";
import { center, end, other, type Point, type Rect, shareAcross, type Way } from "#board/rect";
import type { Cell } from "#engine/page";

/** All of it in pixels. */
export interface Stir {
  /** How far they move, on average. */
  readonly mean: number;
  /** How far the one moves that moves most. */
  readonly most: number;
  /** For those that have too little room now. */
  readonly tight: number;
  /** For each line more that words take. */
  readonly broken: number;
}
/** No box counts more than this, however far it moves. */
const FAR = 160;

/**
 * Compares a page with the one after some changes. New boxes come in between, and the others keep their
 * order. `drawn` is where the hand drew.
 */
export function stirIn(
  before: Laid,
  after: Laid,
  drawn: Rect,
  isNew: (name: string) => boolean,
): Stir {
  const { isThere } = before.part;
  let [sum, count, most, tight, lines, at] = [0, 0, 0, 0, 0, -1];
  for (const next of after.page.cells) {
    const { at: now, box } = next;
    if (isNew(box.name)) {
      continue;
    }
    at += 1;
    if (at === 0 || !isThere[at] || !after.part.isThere[now]) {
      continue;
    }
    const cell = cellAt(before.page, at);
    const [was, is] = [rectOf(before.part, at), rectOf(after.part, now)];
    count += 1;
    tight += pushed(outOf(before, at), outOf(after, now));
    if (isSame(was, is)) {
      continue;
    }
    const by = fills(cell)
      ? shrunkBy(cell, was, is, drawn)
      : movedBy(cell, was, is, () => shiftOf(before, cell, after, next, isNew));
    const moved = Math.min(FAR, by);
    sum += Math.min(FAR, moved + grownBy(cell, was, is));
    most = Math.max(most, moved);
    tight += squeezed(was, is);
    lines += is.wide < was.wide ? linesOf(after, now) - linesOf(before, at) : 0;
  }
  const broken = Math.min(200, Math.max(0, lines) * 40);
  return { mean: count === 0 ? 0 : sum / count, most, tight: Math.min(200, tight), broken };
}

const isSame = (one: Rect, two: Rect): boolean =>
  one.x === two.x && one.y === two.y && one.wide === two.wide && one.high === two.high;
/** What fills its room gets smaller when somebody needs some of it. That's what filling means. */
const fills = ({ box, sits, size }: Cell): boolean =>
  box.rest === true || (sits[0] === "fill" && size[0] < 0);
function shrunkBy(cell: Cell, was: Rect, is: Rect, drawn: Rect): number {
  const [left, top] = [Math.abs(was.x - is.x), Math.abs(was.y - is.y)];
  const [right, low] = [Math.abs(end(was, 0) - end(is, 0)), Math.abs(end(was, 1) - end(is, 1))];
  // The room beside a short word is free, for all that anybody can see.
  const asked = isOnlyWords(cell) ? was : drawn;
  return givenUp(was, asked, 0, left, right) + givenUp(was, asked, 1, top, low);
}
/**
 * Where one of its edges stays, it only got smaller. Nobody minds that where somebody draws, because the
 * new box takes that room. Anywhere else, nobody has asked for it.
 */
function givenUp(was: Rect, asked: Rect, way: Way, one: number, two: number): number {
  const part = Math.min(1, shareAcross(was, asked, other(way)) / ENOUGH);
  return Math.min(one, two) + Math.abs(one - two) * (1 - part);
}
/** Whoever draws over this much of its side means all of it. */
const ENOUGH = 0.6;
/**
 * What stands in the middle of its room moves whenever something comes beside it. So that counts half. And
 * when the room gets smaller or goes elsewhere, it only goes along.
 */
function movedBy(cell: Cell, was: Rect, is: Rect, shift: () => Point): number {
  const by = [is.x - was.x, is.y - was.y] as const;
  const sits = saidBy(cell);
  if (!sits.includes("middle")) {
    return Math.abs(by[0]) + Math.abs(by[1]);
  }
  const along = shift();
  const inRoom = (way: Way): number =>
    sits[way] === "middle" ? Math.abs(by[way] - along[way]) / 2 : Math.abs(by[way]);
  return inRoom(0) + inRoom(1);
}
/** How far the middle of its room has moved. That's the box around it, and not a row that has just come. */
function shiftOf(
  before: Laid,
  { up }: Cell,
  after: Laid,
  next: Cell,
  isNew: (name: string) => boolean,
): Point {
  let room = cellAt(after.page, next.up);
  while (isNew(room.box.name)) {
    room = cellAt(after.page, room.up);
  }
  const [was, is] = [rectOf(before.part, up), rectOf(after.part, room.at)];
  return [center(is, 0) - center(was, 0), center(is, 1) - center(was, 1)];
}
const grownBy = (cell: Cell, was: Rect, is: Rect): number =>
  fills(cell) ? 0 : (Math.abs(was.wide - is.wide) + Math.abs(was.high - is.high)) / 2;
/** But nobody wants most of a box gone. */
const squeezed = (was: Rect, is: Rect): number =>
  is.wide < was.wide / 3 || is.high < was.high / 3 ? 40 : 0;

/** How far a box sticks out of the one around it. */
function outOf({ page, part }: Laid, at: number): number {
  const { up } = cellAt(page, at);
  const edge = (from: readonly number[], size: readonly number[], k: number): number =>
    (from[k] ?? 0) + (size[k] ?? 0);
  const { x, y, w, h } = part;
  return Math.max(edge(x, w, at) - edge(x, w, up), edge(y, h, at) - edge(y, h, up));
}
const pushed = (was: number, is: number): number =>
  is > 2 && is > was + 2 ? Math.min(120, 30 + is) : 0;

function linesOf({ page, part, means }: Laid, at: number): number {
  const cell = cellAt(page, at);
  const room = (part.w[at] ?? 0) - cell.look.padX * 2;
  return isOnlyWords(cell) ? means.ruler.lines(part, at, room) : 1;
}
