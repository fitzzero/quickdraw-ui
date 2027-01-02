// Why the boxes in a row or in a column are as large as they are. From its beginning to its end there's either a box or room
// in it, and each of them has a reason: a number, the words in it, the rest of the room, or the place where it stands.
import type { Way } from "#bones/place";
import { aboutBox, type By } from "#board/about";
import { sizedIn } from "#board/about-size";
import { edgesOf } from "#board/columns";
import { type Home, homeAt, linesOfKids } from "#board/home";
import { cellAt, type Kid, type Laid, numberOf } from "#board/lay";
import { end, start } from "#board/rect";
import { isLifted } from "#engine/page";

/** From here to there, along the way in which the boxes follow each other. */
export interface Span {
  readonly from: number;
  readonly to: number;
}
/** One of the boxes, and what makes it so long. */
export interface One extends Span {
  readonly kid: Kid;
  readonly by: By;
}
export interface Room extends Span {
  /**
   * The look leaves a gap between two boxes. All other room is free, and nobody takes it. It pushes when that is what brings
   * a box to the middle or to the end.
   */
  readonly is: "gap" | "free" | "push";
}
export interface Why {
  readonly home: Home;
  readonly ones: readonly One[];
  readonly rooms: readonly Room[];
  /** What sticks out at its end, because there's more in it than fits. */
  readonly out: Span | undefined;
}
/** Nobody sees less than that. */
const NOTHING = 0.5;
const isSeen = ({ from, to }: Span): boolean => to - from > NOTHING;

/**
 * For the box at this address, when it holds others. Otherwise it's about the one around it. What is in a part that is used
 * again can't be taken here, so such a part is one box, too.
 */
export function whyIn(laid: Laid, path: string): Why | undefined {
  const { page, part } = laid;
  const at = numberOf(page, path);
  if (at < 0 || !part.isThere[at]) {
    return undefined;
  }
  const [cell, own] = [cellAt(page, at), homeAt(laid, at)];
  if (own.kids.length > 0) {
    return whyOf(laid, own);
  }
  return cell.up < 0 || isLifted(cell) ? undefined : whyOf(laid, homeAt(laid, cell.up), at);
}
function whyOf(laid: Laid, home: Home, selectedAt?: number): Why | undefined {
  const scoped = home.cell.wraps ? scopeToLine(home, selectedAt) : home;
  const { along, inner, kids } = scoped;
  const ones = kids
    .map((kid) => {
      const { cell, box } = kid;
      const { by } = sizedIn(laid, { cell, box, home: scoped, kid }, along);
      // In a row of a table, it's about the columns.
      const rect = along === 0 ? edgesOf(laid, cell.at) : kid.rect;
      return { kid, by, ...seenIn(scoped, { from: start(rect, along), to: end(rect, along) }) };
    })
    .filter((one) => isSeen(one) || scoped.cell.box.scrolls === undefined);
  if (ones.length === 0) {
    return undefined;
  }
  const whole = { from: start(inner, along), to: end(inner, along) };
  return {
    home: scoped,
    ones,
    rooms: roomsIn(scoped, ones, whole).filter(isSeen),
    out: outOf(scoped, whole),
  };
}
function scopeToLine(home: Home, selectedAt: number | undefined): Home {
  const lines = linesOfKids(home.kids);
  const matched =
    selectedAt === undefined
      ? undefined
      : lines.find((one) => one.kids.some(({ cell }) => cell.at === selectedAt));
  const line = matched ?? lines[0];
  return line ? { ...home, kids: line.kids } : home;
}
/** What scrolls shows only some of them, and a part of the one that is cut off there. Nothing stands outside of it. */
const seenIn = ({ along, cell, rect }: Home, { from, to }: Span): Span =>
  cell.box.scrolls === undefined
    ? { from, to }
    : { from: Math.max(from, start(rect, along)), to: Math.min(to, end(rect, along)) };
/** All the room before the boxes, between them and behind them. */
function roomsIn({ gap, cell }: Home, ones: readonly One[], whole: Span): readonly Room[] {
  const [first, last] = [ones[0], ones.at(-1)];
  if (!first || !last) {
    return [];
  }
  return [
    { from: whole.from, to: first.from, is: first.kid.side === "start" ? "free" : "push" },
    ...ones.slice(1).map((one, k): Room => {
      const { to: from } = ones[k] ?? one;
      const isWider = one.from - from > gap + NOTHING;
      // In a table, that's a column in which this row has nothing.
      return { from, to: one.from, is: isWider ? (cell.lined ? "free" : "push") : "gap" };
    }),
    { from: last.to, to: whole.to, is: last.kid.side === "middle" ? "push" : "free" },
  ];
}
/** What scrolls has no end, and a page grows with what is in it. So there it's what goes on below its screen. */
function outOf({ along, cell, kids, over }: Home, { to: last }: Span): Span | undefined {
  if (cell.box.scrolls || cell.wraps) {
    return undefined;
  }
  const to = Math.max(last, ...kids.map(({ rect }) => end(rect, along)));
  const out = over > 0 ? { from: last - over, to: last } : { from: last, to };
  return isSeen(out) ? out : undefined;
}

/** What a press on the line beside a box makes of it, one after another. */
const TURNS = ["content", "column", "rows", "rest", "number"] as const;
/** Whatever comes after what makes it so long now, or nothing when it can't be anything else. A number is the one that it has. */
export function nextFor(laid: Laid, path: string, way: Way): Turned | undefined {
  const size = aboutBox(laid, path)?.sizes[way];
  if (!size) {
    return undefined;
  }
  const { by, now, could } = size;
  const all = TURNS.filter((one) => could.includes(one));
  const next = all[(all.findIndex((one) => one === by) + 1) % all.length];
  return next === undefined || next === by ? undefined : next === "number" ? now : next;
}
export type Turned = number | "content" | "column" | "rows" | "rest";
