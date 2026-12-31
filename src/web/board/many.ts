// What stands behind a box that can be there any number of times: two more, each fainter, or the edges of a pile where
// there's no room for those.
import { copiesOn, FADES, stepOf } from "#board/copies";
import { cellAt, isOnlyWords, rectOf } from "#board/lay";
import { end } from "#board/rect";
import type { Part } from "#engine/given";
import type { Composer, View } from "#engine/frame";
import type { Cell, Page } from "#engine/page";
import { drawPart, newDrawn, type Pen } from "#engine/part";
import type { Shapes } from "#engine/shape";
import type { Glide } from "#web/board/glide";
import { faded, type Ink } from "#web/board/ink";

/** Draws them into the shapes of their page. So as long as nothing on the page moves, they stay on the graphics card. */
export function manyBehind(ink: Ink): NonNullable<Pen["behind"]> {
  const [one, { paper }] = [newDrawn(), ink.skin];
  const nothing = (): void => {};
  const pen: Pen = {
    ...{ begin: nothing, oldest: () => 0, gone: () => 0 },
    write: (...line) => ink.write(...line),
    isDotted: (cell) => ink.isDotted(cell),
    slab: (...box) => ink.slab(...box),
    rows: (part, cell) => ink.rows(part, cell),
    // It says what the first one is. Nobody has to read that three times.
    name: nothing,
  };
  return (part, cell, shapes, heights) => {
    if (cell.box.many !== true || cell.up < 0) {
      return;
    }
    const copies = copiesOn(ink.goal ?? part).filter(({ at }) => at === cell.at);
    if (copies.length === 0) {
      drawPile(part, cell, shapes, ink);
      return;
    }
    drawPart(part, paper, pen, one, -1, cell.at, heights);
    for (const { own, place } of [...copies].reverse()) {
      shapes.copy(one.shapes, 0, one.shapes.count, own - place);
    }
  };
}
/** So much further each edge of a pile shows, in pixels of the page. */
const FURTHER = 3;
function drawPile(part: Part, cell: Cell, shapes: Shapes, ink: Ink): void {
  const { at, up, place, look } = cell;
  const { along } = cellAt(part.list as Page, up);
  const { x, y, wide, high } = rectOf(part, at);
  for (const nth of [2, 1] as const) {
    const [by, much] = [FURTHER * nth, FADES[nth - 1] ?? 0];
    const [beside, below] = [
      { x: x + by, y: y + by, wide, high: high - by * 2 },
      { x: x + by, y: y + by, wide: wide - by * 2, high },
    ];
    if (isOnlyWords(cell)) {
      // Words have no edge that one could see, and nothing to hide the rest of a pile. So it's only its lower edges.
      const fill = faded(ink.skin.paper.names, much);
      shapes.box({ ...below, y: end(below, 1) - 1, high: 1 }, { place, fill });
    } else {
      const { fill, line, round } = look;
      const edge = faded(look.edge, much);
      shapes.box(along === 0 ? beside : below, { place, fill, edge, line, round });
    }
  }
}
/** The places of the copies, right behind those of their page. While a box is on its way, they go along. */
export function placeCopies(
  { places }: Composer,
  { goal, part }: Glide,
  views: readonly View[],
): void {
  for (const { at, nth, place, places: count } of copiesOn(goal.part)) {
    const [across, down] = stepOf(part, at);
    const outer = views[place]?.clip;
    for (const view of views.slice(place, place + count)) {
      const { x, y, scale, clip, isMoving } = view;
      const [right, below] = [across * nth * scale, down * nth * scale];
      const moved = {
        left: Math.max(clip.left + right, outer?.left ?? 0),
        top: Math.max(clip.top + below, outer?.top ?? 0),
        right: Math.min(clip.right + right, outer?.right ?? 0),
        bottom: Math.min(clip.bottom + below, outer?.bottom ?? 0),
        round: clip.round,
      };
      const seen = clip === outer ? clip : moved;
      places.add(x + right, y + below, scale, seen, isMoving, FADES[nth - 1]);
    }
  }
}
