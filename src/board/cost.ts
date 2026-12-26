// What a new box does to those that were there before. Nobody wants them to move, or their words to
// break into more lines.
import { cellAt, isOnlyWords, type Laid, rectOf } from "#board/lay";
import { end, type Rect } from "#board/rect";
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

/** Compares a page with the one after some changes. New boxes come in between, and the others keep their order. */
export function stirIn(before: Laid, after: Laid, isNew: (name: string) => boolean): Stir {
  const { isThere } = before.part;
  let [sum, count, most, tight, lines, at] = [0, 0, 0, 0, 0, -1];
  for (const { at: now, box } of after.page.cells) {
    if (isNew(box.name)) {
      continue;
    }
    at += 1;
    if (at === 0 || !isThere[at] || !after.part.isThere[now]) {
      continue;
    }
    const cell = cellAt(before.page, at);
    const [was, is] = [rectOf(before.part, at), rectOf(after.part, now)];
    const moved = Math.min(FAR, movedBy(cell, was, is));
    count += 1;
    sum += Math.min(FAR, moved + grownBy(cell, was, is));
    most = Math.max(most, moved);
    tight += squeezed(cell, was, is) + pushed(outOf(before, at), outOf(after, now));
    lines += is.wide < was.wide ? linesOf(after, now) - linesOf(before, at) : 0;
  }
  const broken = Math.min(200, Math.max(0, lines) * 40);
  return { mean: count === 0 ? 0 : sum / count, most, tight: Math.min(200, tight), broken };
}

/** What fills its room gets smaller, and nobody minds. That's what filling means. */
const fills = ({ box, sits, size }: Cell): boolean =>
  box.rest === true || (sits[0] === "fill" && size[0] < 0);
function movedBy(cell: Cell, was: Rect, is: Rect): number {
  const [left, top] = [Math.abs(was.x - is.x), Math.abs(was.y - is.y)];
  if (!fills(cell)) {
    // What stands in the middle moves whenever something comes beside it. So that counts half.
    return cell.sits.includes("middle") ? (left + top) / 2 : left + top;
  }
  // Where one of its edges stays, it only got smaller.
  const [right, low] = [Math.abs(end(was, 0) - end(is, 0)), Math.abs(end(was, 1) - end(is, 1))];
  return Math.min(left, right) + Math.min(top, low);
}
const grownBy = (cell: Cell, was: Rect, is: Rect): number =>
  fills(cell) ? 0 : (Math.abs(was.wide - is.wide) + Math.abs(was.high - is.high)) / 2;
/** But nobody wants most of it gone. */
const squeezed = (cell: Cell, was: Rect, is: Rect): number =>
  fills(cell) && (is.wide < was.wide / 3 || is.high < was.high / 3) ? 40 : 0;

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
