// The changes for another place in the box around it: one of nine, or all of the room. They end up as the same words as
// those of a hand that carries the box there.
import type { Change } from "#bones/act";
import type { Sits, Way } from "#bones/place";
import type { Facts } from "#bones/tree";
import { hasContent, type There, thereIn } from "#board/about";
import { saidIn, SIZES } from "#board/adjust-size";
import { again, isSmallCell } from "#board/again";
import { Draft } from "#board/draft";
import { type Laid, rectOf } from "#board/lay";
import { other, size } from "#board/rect";
import { placeFor } from "#board/size";

export type Spot = "start" | "middle" | "end";

/**
 * What takes the rest can't stand in the middle beside that: one word for the middle would mean both ways. Only a small one
 * in a row stands there without a word.
 */
export const canStandAt = (
  { cell, box, home }: Pick<There, "cell" | "box" | "home">,
  spots: readonly [across: Spot, down: Spot],
): boolean =>
  !box.rest || !home || isSmallCell(cell, home.along) || spots[other(home.along)] !== "middle";
/** What takes the rest has no place along the others, so there it stays that. */
export function placed(
  laid: Laid,
  path: string,
  spots: readonly [across: Spot, down: Spot],
): readonly Change[] {
  const there = thereIn(laid, path);
  if (!there) {
    return [];
  }
  const { cell, box, home, kid } = there;
  const draft = new Draft();
  if (!home || !kid) {
    const at = placeFor(...spots);
    draft.set(path, { ...keeps(laid, there, 0), ...keeps(laid, there, 1), ...(at && { at }) });
    return draft.changes;
  }
  const { along } = home;
  const way = other(along);
  const [long, wide] = [spots[along], spots[way]];
  // At the start, no word is needed for what has a size. And a small one in a row needs none for the middle.
  const isPlain = isSmallCell(cell, along)
    ? wide === "middle"
    : wide === "start" && long === "start" && cell.size[way] >= 0;
  const across: Sits = isPlain ? "fill" : wide;
  const stand = { along: long === "start" ? "fill" : long, across, isFull: false } as const;
  const { now, not = [] } = again(kid, along, stand, box.rest === true);
  draft.settle(path, box, { now: { ...now, ...keeps(laid, there, way) }, not });
  return draft.changes;
}
/** An empty box that fills the room would be gone without that. So it keeps the size that it has now. */
const keeps = (laid: Laid, { cell }: There, way: Way): Facts =>
  cell.size[way] < 0 && cell.sits[way] === "fill" && !hasContent(cell)
    ? { [SIZES[way]]: Math.max(1, Math.round(size(rectOf(laid.part, cell.at), way))) }
    : {};

/** It fills all the room that it's in: across, or both ways when it lies on top. One at the bottom stays down there. */
export function filled(laid: Laid, path: string): readonly Change[] {
  const { box, home, kid } = thereIn(laid, path) ?? {};
  const draft = new Draft();
  if (home && kid) {
    // Not in the middle, because that one word would mean both ways.
    const along = kid.cell.sits[home.along] === "end" ? "end" : "fill";
    const stand = { along, across: "fill", isFull: true } as const;
    draft.settle(path, kid.box, again(kid, home.along, stand, kid.box.rest === true));
  } else if (box) {
    draft.set(path, {}, saidIn(box, ["at", "wide", "high", "lines"]));
  }
  return draft.changes;
}
