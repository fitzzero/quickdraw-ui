// What a hand does on a page, and what it means by that: some changes, and the page as it would be after
// them. Whoever draws sees that page before letting go.
import type { Change } from "#bones/act";
import { around } from "#bones/address";
import { change } from "#bones/change";
import { clear } from "#board/clear";
import type { Draft } from "#board/draft";
import { type Laid, layPage, numberOf, rectOf } from "#board/lay";
import type { Point, Rect } from "#board/rect";
import { redraw } from "#board/redraw";
import { lookingAfter } from "#board/states";

/** A hand that pulls, from where it went down to where it is now. */
export interface Pull {
  readonly from: Point;
  readonly to: Point;
  /** How far off a hand may be, in pixels of the page. A finger needs more than a mouse. */
  readonly slack: number;
}
/** A box in a hand, over a page. It can come from another page. */
export interface Carry {
  /** The address of the box. */
  readonly box: string;
  /** Where the hand is, and where the box is shown meanwhile. */
  readonly at: Point;
  readonly rect: Rect;
  /** How far off a hand may be, in pixels of the page. */
  readonly slack: number;
}
/**
 * Where a hand is, for everything that asks about it. `last` is what this said before. It follows the
 * hand on a short rope, so nothing trembles when the hand shakes a little.
 */
export function steady(last: Point, hand: Point, slack: number): Point {
  const far = Math.hypot(hand[0] - last[0], hand[1] - last[1]);
  const part = far <= slack / 2 ? 0 : 1 - slack / 4 / far;
  return [last[0] + (hand[0] - last[0]) * part, last[1] + (hand[1] - last[1]) * part];
}

export type How = "inside" | "beside" | "around" | "on top" | "cut" | "size";
export interface Reading {
  readonly how: How;
  /** For `change`, or for whoever keeps the drawing. */
  readonly changes: readonly Change[];
  /** The address that the box has after them, and where it lies then. */
  readonly box: string;
  readonly rect: Rect;
  readonly after: Laid;
}

/** The page after changes that can always be done. Nothing checks them, so a hand needn't wait for that. */
export function layAfter(
  { tree, page, means }: Laid,
  changes: readonly Change[],
  over = means.over,
): Laid {
  const looking = { ...lookingAfter(means, changes), over };
  return layPage(redraw(tree, changes), page.screen, looking);
}
/** What a hand means by such changes. */
export function plainly(laid: Laid, how: How, changes: readonly Change[], box: string): Reading {
  const after = layAfter(laid, changes);
  return { how, changes, box, rect: rectOf(after.part, numberOf(after.page, box)), after };
}
/** Does the changes and lays the page out. Nothing comes back when one of them can't be done. */
export function readingOf(
  laid: Laid,
  how: How,
  changes: readonly Change[],
  box: string,
): Reading | undefined {
  const { tree, wrong } = change(laid.tree, changes);
  if (wrong.length > 0) {
    return undefined;
  }
  const after = layPage(tree, laid.page.screen, lookingAfter(laid.means, changes));
  const rect = rectOf(after.part, numberOf(after.page, box));
  // Where nothing is different, there is nothing to do.
  return { how, changes: tree === laid.tree ? [] : changes, box, rect, after };
}

/** What a hand means when it takes a box from here to there, after these changes. */
export function leaving(
  laid: Laid,
  how: How,
  { changes }: Draft,
  from: string,
  to: string,
): Reading | undefined {
  const { tree, wrong } = change(laid.tree, changes);
  const more = wrong.length === 0 ? clear(tree, around(from)) : [];
  // The new place can be in there as well, so it may have another address then.
  const { moved } = change(tree, more);
  return (
    readingOf(laid, how, [...changes, ...more], moved.get(to) ?? to) ??
    // Something else needs that row, so it stays.
    readingOf(laid, how, changes, to)
  );
}
