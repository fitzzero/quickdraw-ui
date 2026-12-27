// What a browser has to know of a side. It draws nothing of that: a page without the engine looks as in a flat look. But
// while the engine draws, the element lies on the picture unseen, and there the side is a part of it. So one can press a
// thing at its side as well, and the ring around the focus goes around all of it.
import { isUsed } from "#bones/tree";
import type { Css } from "#engine/flesh";
import { canBePressed, type Cell, isFace, isScroller } from "#engine/page";
import { css } from "#twin/color";

/** What can be pressed as a whole, and has nothing else to show behind what is in it. A list is as many as it has rows. */
function isThing(cell: Cell): boolean {
  const { rows, box } = cell;
  const isOther = rows !== undefined || isFace(cell) || isScroller(cell);
  return (
    !isOther &&
    (box.kind === "button" || box.kind === "link" || (!isUsed(box.kind) && canBePressed(cell)))
  );
}
const BEHIND = 'content:"";position:absolute;z-index:-1;border-radius:inherit';

export const sideOf: NonNullable<Css["side"]> = (me, cell, { paper, names }) => {
  const { thick = 0, states } = cell.look;
  const rises = Math.max(0, states?.hover?.rises ?? 0);
  if (thick + rises === 0 || !isThing(cell)) {
    return "";
  }
  const own = isUsed(cell.box.kind) ? me : `${me}[data-press]`;
  const side = [
    `${own}::after{${BEHIND};inset:0 0 ${-thick}px}`,
    `${own}:focus-visible{outline-color:transparent}`,
    `${own}:focus-visible::after{outline:inherit;outline-color:${css(paper.ring)};outline-offset:inherit}`,
  ];
  // As it comes, it leaves the place where its lower end was. A mouse that rests there would lose it, and it would go back
  // and come again without end. So for a while, that place belongs to it as well. A name would need the same room.
  const canStay = rises > 0 && (!names || cell.named === undefined);
  const below = `${own}:hover::before{${BEHIND};inset:0 0 ${-thick - rises}px}`;
  return [
    // With this, what sticks out of it is only to be seen. No list gets longer by that.
    `${own}{contain:layout}`,
    ...(thick > 0 ? side : []),
    canStay ? `@media(hover:hover) and (prefers-reduced-motion:no-preference){${below}}` : "",
  ].join("");
};
