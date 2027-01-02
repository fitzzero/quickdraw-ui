// Where a carried box lands: in the box under the hand, at the nearest gap. On the edge of a box it
// lands beside that box. Beside a word, where the room looks free, the two of them get a row.
import { around, entryAt, whole } from "#bones/address";
import { Draft } from "#board/draft";
import {
  type Edge,
  goesTo,
  type Home,
  homeUnder,
  isOpen,
  lineSlotIn,
  linesOfKids,
  slotIn,
  stateIn,
} from "#board/home";
import { isAsTable, type Kid, type Laid, pictureOf } from "#board/lay";
import { Names, withFreeName } from "#board/names";
import { pairOf } from "#board/pair";
import { type Carry, leaving, type Reading } from "#board/reading";
import { center, end, holds, other, size, start } from "#board/rect";
import { placedFor } from "#board/size";
import { makeRow, type Spot } from "#board/wrap";

/**
 * What it means to let go of a box here. `laid` is the page from before it was picked up. Nothing comes
 * back for what lies on top, because that has no place among the others.
 */
export function drop(laid: Laid, carry: Carry): Reading | undefined {
  const { box: from, rect, slack } = carry;
  const [box, was] = [from, around(from)].map((path) => entryAt(laid.tree, path)?.box);
  const all = box && whole(laid.tree, box);
  if (!all || !was || all.over !== undefined || !isOpen(laid, 0)) {
    return undefined;
  }
  const { home, edge } = homeUnder(laid, carry);
  const word = edge ? undefined : wordUnder(laid, home, carry);
  const draft = new Draft();
  const spot = word ? besideWord(draft, laid, home, word, carry) : gapUnder(home, edge, carry);
  const own = withFreeName(draft, laid, from, spot.path, word);
  const to = draft.move(own, spot.path, spot.place);
  const placed = placedFor(rect, spot.slot, slack, all, was.row ? 0 : 1);
  const now = { ...placed, ...(spot.path === home.path && stateIn(laid, home, from)) };
  draft.settle(to, box, { now });
  return leaving(laid, word ? "beside" : "inside", draft, from, to);
}

/** The box that the hand is beside, although it's still over it: near one of its ends, or behind its letters. */
function wordUnder(laid: Laid, { kids, along }: Home, carry: Carry): Kid | undefined {
  const { at: hand, slack } = carry;
  const kid = kids.find(({ rect }) => holds(rect, hand));
  const way = other(along);
  // A row is as wide as its table, so nothing stands beside it.
  if (!kid || isAsTable(kid.cell) || size(kid.rect, way) <= slack * 9) {
    return undefined;
  }
  const { rect, cell } = kid;
  const [before, after] = [hand[way] - start(rect, way), end(rect, way) - hand[way]];
  const isNearEnd =
    Math.min(before, after) < size(rect, way) / 5 && goesTo(laid, carry, way, after < before);
  const isInLine = Math.abs(hand[along] - center(rect, along)) < size(rect, along) / 4;
  const isBehind = hand[way] > end(pictureOf(laid, cell.at), way) + slack;
  return isNearEnd || (isInLine && isBehind) ? kid : undefined;
}
const besideWord = (draft: Draft, laid: Laid, home: Home, word: Kid, carry: Carry): Spot =>
  makeRow(
    draft,
    pairOf({ laid, rect: carry.rect, slack: carry.slack }, home, [word]),
    new Names(laid.page),
  );

/** The nearest gap, or the one on this side of the box that the hand is on the edge of. */
function gapUnder(home: Home, edge: Edge | undefined, { at: hand }: Carry): Spot {
  const { kids, along, path, cell } = home;
  if (cell.wraps && kids.length > 0) {
    return wrappedGapUnder(home, edge, hand);
  }
  const next = edge
    ? kids.findIndex((kid) => kid.cell.at === edge.at) + (edge.isAfter ? 1 : 0)
    : kids.filter(({ rect }) => center(rect, along) < hand[along]).length;
  const [before, after] = [kids[next - 1], kids[next]];
  const place = before ? { after: before.path } : after ? { before: after.path } : "last";
  return { path, place, slot: slotIn(home, before, after) };
}
function wrappedGapUnder(home: Home, edge: Edge | undefined, hand: Carry["at"]): Spot {
  const { kids, path, gap } = home;
  const lines = linesOfKids(kids);
  if (edge) {
    const line = lines.find((one) => one.kids.some((kid) => kid.cell.at === edge.at));
    const lineKids = line?.kids ?? kids;
    const next = lineKids.findIndex((kid) => kid.cell.at === edge.at) + (edge.isAfter ? 1 : 0);
    return spotInWrappedLine(home, line, lineKids, next);
  }
  const last = lines.at(-1);
  if (last && hand[1] > last.bottom + gap / 2) {
    return { path, place: "last", slot: lineSlotIn(home, undefined) };
  }
  const line = lines.find((one) => hand[1] <= one.bottom + gap / 2) ?? last;
  const lineKids = line?.kids ?? [];
  const next = lineKids.filter(({ rect }) => center(rect, 0) < hand[0]).length;
  return spotInWrappedLine(home, line, lineKids, next);
}
function spotInWrappedLine(
  home: Home,
  line: ReturnType<typeof linesOfKids>[number] | undefined,
  lineKids: readonly Home["kids"][number][],
  next: number,
): Spot {
  const [before, after] = [lineKids[next - 1], lineKids[next]];
  const place = before ? { after: before.path } : after ? { before: after.path } : "last";
  return { path: home.path, place, slot: lineSlotIn(home, line, before, after) };
}
