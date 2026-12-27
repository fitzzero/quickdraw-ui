// What a browser has to know of a side. It draws nothing of that: a page without the engine looks as in a flat look. But
// while the engine draws, the element lies on the picture unseen, and there the side is a part of it. So one can press a
// thing at its side as well, and the ring around the focus goes around all of it.
import { isUsed } from "#bones/tree";
import type { Css } from "#engine/flesh";
import { canBePressed, type Cell } from "#engine/page";
import { css } from "#twin/color";

/** What can be pressed as a whole. A list is as many as it has rows. */
function isThing(cell: Cell): boolean {
  const { kind } = cell.box;
  const isOne = kind === "button" || kind === "link" || (!isUsed(kind) && canBePressed(cell));
  return isOne && cell.rows === undefined;
}
/**
 * It lies behind everything that is in the box. A picture has its letter and its edge there, and one sees neither of them
 * while the engine draws.
 */
const BEHIND = 'content:"";position:absolute;z-index:-1;align-self:auto;border-radius:inherit';

export const sideOf: NonNullable<Css["side"]> = (me, cell, { paper, names }) => {
  const { thick = 0, states } = cell.look;
  const canMove = [states?.hover, states?.press].some((one) => one?.rises || one?.leans);
  if (!isThing(cell) || (thick === 0 && !canMove)) {
    return "";
  }
  const own = isUsed(cell.box.kind) ? me : `${me}[data-press]`;
  const below = `${BEHIND};inset:0 0 ${-thick}px;pointer-events:inherit`;
  const side = [
    `${own}::after{${below}}`,
    `${own}:focus-visible{outline-color:transparent}`,
    `${own}:focus-visible::after{outline:inherit;outline-color:${css(paper.ring)};outline-offset:inherit}`,
  ];
  // As it comes, it leaves a part of the place that it has at rest. A mouse that rests there would lose it, and it would go
  // back and come again without end. So as long as it isn't at rest, that place belongs to it as well. Its element says how
  // to get back there, counted from the middle of its face. A name would need the same room.
  const hold = `${own}::before{${below};transform:var(--qd-back);transform-origin:50% calc(50% - ${thick / 2}px)}`;
  return [
    // With `contain`, what sticks out of it is only to be seen, so no list gets longer by that. With a `transform` at rest, a
    // browser has nothing to lay out when it comes. And what stands on it doesn't take the way back from it.
    `${own}{contain:layout;transform:translate(0);--qd-back:none}`,
    ...(thick > 0 ? side : []),
    canMove && (!names || cell.named === undefined) ? hold : "",
  ].join("");
};
