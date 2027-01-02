// The changes for another size: so many pixels, or whatever else makes a box so large. They end up as the same words as
// those of a hand that pulls an edge.
import type { Change } from "#bones/act";
import { type Sits, sitsAt, type Way } from "#bones/place";
import type { Box, Facts } from "#bones/tree";
import { type By, type There, thereIn } from "#board/about";
import { again, isSmallCell, standsStill } from "#board/again";
import { Draft } from "#board/draft";
import { type Home, slotIn } from "#board/home";
import type { Kid, Laid } from "#board/lay";
import { columnOf, edgesOf, resize, tellWidth } from "#board/resize";
import { placeFor } from "#board/size";

export { tellWidth } from "#board/resize";
export const SIZES = ["wide", "high"] as const;
/** Everything that can say how large a box is there, but for the rest. */
const SAY_SIZE = [["wide"], ["high", "lines"]] as const;
/** Only those that it really says. */
export const saidIn = (box: Box, facts: readonly (keyof Facts)[]): readonly (keyof Facts)[] =>
  facts.filter((fact) => box[fact] !== undefined);

export function sized(
  laid: Laid,
  path: string,
  way: Way,
  to: Exclude<By, "number"> | number,
): readonly Change[] {
  const there = thereIn(laid, path);
  if (!there || to === "lines") {
    // So many lines are something of their own (`lined`). Here, that's only what makes it so high already.
    return [];
  }
  const { cell, home, kid } = there;
  if (typeof to === "number") {
    const rect = edgesOf(laid, cell.at);
    const pulled = way === 0 ? { ...rect, wide: to } : { ...rect, high: to };
    const how = { rect: pulled, ways: [way], slack: 0, exact: [way] } as const;
    return resize(laid, path, how)?.changes ?? [];
  }
  const draft = new Draft();
  const column = way === 0 ? columnOf(laid, cell) : undefined;
  if (to === "column") {
    draft.set(path, {}, saidIn(there.box, ["wide", "rest"]));
  } else if (column) {
    tellWidth(draft, column, to === "rest" ? to : undefined);
  } else if (home && kid) {
    sizeAmong(draft, home, kid, way, to);
  } else {
    sizeAlone(draft, path, there, way, to);
  }
  return draft.changes;
}
/** The same words as when a hand carries it to where it is, but for this direction. */
function sizeAmong(draft: Draft, home: Home, kid: Kid, way: Way, to: By): void {
  const { box, cell, path } = kid;
  const { along } = home;
  const still = standsStill(kid, slotIn(home), 0);
  const isRest = box.rest === true;
  const keepsSize = Boolean(home.cell.box.wraps);
  if (to === "rest") {
    // One word for the middle would mean both ways.
    const isMiddle = still.across === "middle" && !isSmallCell(cell, along);
    draft.settle(
      path,
      box,
      again(kid, along, isMiddle ? { ...still, across: "start" } : still, true, keepsSize),
    );
  } else if (to === "fill") {
    const stand = { ...still, across: "fill", isFull: true } as const;
    draft.settle(path, box, again(kid, along, stand, isRest, keepsSize));
  } else if (way === along) {
    draft.set(path, {}, saidIn(box, [...SAY_SIZE[way], "rest"]));
  } else {
    // Without a word, it would fill the room.
    const isOpen = still.across === "fill" && !isSmallCell(cell, along);
    const stand = { ...still, across: isOpen ? "start" : still.across, isFull: false } as const;
    const { now, not = [] } = again(kid, along, stand, isRest, keepsSize);
    draft.settle(path, box, { now, not: [...not, ...SAY_SIZE[way]] });
  }
}
/** A page, or something that lies on top of one. There, a place says that it's only as large as its content. */
function sizeAlone(draft: Draft, path: string, { cell, box }: There, way: Way, to: By): void {
  const own = SAY_SIZE[way];
  if (cell.up < 0) {
    draft.set(path, {}, saidIn(box, own));
    return;
  }
  const sits = (one: Way): Sits => sitsAt(box.at, one);
  const next = to === "fill" ? "fill" : sits(way) === "fill" ? "start" : sits(way);
  const at = way === 0 ? placeFor(next, sits(1)) : placeFor(sits(0), next);
  const gone = saidIn(box, at === undefined ? [...own, "at"] : own);
  draft.set(path, at === undefined || at === box.at ? {} : { at }, gone);
}
