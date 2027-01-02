// What stands behind a box that can be there any number of times: two more, each fainter, or the edges of a pile where
// there's no room for those.
import { type Copy, copiesOn, FADES, offsetOf } from "#board/copies";
import { cellAt, isOnlyWords, rectOf } from "#board/lay";
import { end } from "#board/rect";
import { type Composer, isCutWithin, type View } from "#engine/frame";
import type { Cell, Page } from "#engine/page";
import { drawPart, newDrawn, type Pen } from "#engine/part";
import { type Clip, PLACE, type Places } from "#engine/places";
import type { Shapes } from "#engine/shape";
import type { Glide } from "#web/board/glide";
import { faded, type Ink } from "#web/board/ink";

type Part = Glide["part"];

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
type Pending = readonly [row: number, key: object, clip: Clip];
const shift = (c: Clip, dx: number, dy: number): Clip => ({
  left: c.left + dx,
  top: c.top + dy,
  right: c.right + dx,
  bottom: c.bottom + dy,
  round: c.round,
});

/** The places of the copies, right behind those of their page. While a box is on its way, they go along. */
export function placeCopies(
  { places }: Composer,
  { goal, part }: Glide,
  views: readonly View[],
): void {
  const copies = copiesOn(goal.part);
  const root = views[0];
  if (copies.length === 0 || !root) {
    return;
  }
  const first = root.row ?? 0;
  const endViews = first + views.length;
  const saved =
    places.count > endViews ? places.data.slice(endViews * PLACE, places.count * PLACE) : undefined;
  if (saved) {
    places.count = endViews;
  }
  const ghosts = copies.reduce((sum, { places: count }) => sum + count, 0);
  const pending: Pending[] = [];
  for (const copy of copies) {
    placeCopy(places, part, views, copy, [first, endViews, ghosts], pending);
  }
  if (saved) {
    const at = places.count;
    for (let k = 0; k < saved.length; k += PLACE) {
      places.add(0, 0, 1, root.clip);
    }
    places.data.set(saved, at * PLACE);
    for (let r = first; r < endViews; r++) {
      const outer = places.data[r * PLACE + 10] ?? 0;
      if (outer >= endViews) {
        places.data[r * PLACE + 10] = outer + ghosts;
      }
    }
  }
  const cuts = new Map<object, number>();
  for (const [row, key, clip] of pending) {
    const outer = cuts.get(key) ?? places.cut(clip, root.scale, root.isMoving);
    cuts.set(key, outer);
    places.around(row, outer);
  }
}

function placeCopy(
  places: Places,
  part: Part,
  views: readonly View[],
  { at, nth, place, places: count, own }: Copy,
  [first, endViews, ghosts]: readonly [number, number, number],
  pending: Pending[],
): void {
  const [across, down] = offsetOf(part, at, nth);
  const outerView = views[place] as View;
  const outer = outerView.clip;
  const much = FADES[nth - 1];
  const shifted = new Map<number, readonly [clip: Clip, drawn: Clip]>();
  for (let k = 0; k < count; k++) {
    const view = views[place + k] as View;
    const { x, y, scale, clip, isMoving } = view;
    const [dx, dy] = [across * scale, down * scale];
    if (k === 0) {
      const a = view.around ?? 0;
      places.add(x + dx, y + dy, scale, clip, isMoving, much, a >= endViews ? a + ghosts : a);
      continue;
    }
    const drawn = shift(clip.drawn ?? clip, dx, dy);
    const seen: Clip = {
      left: Math.max(clip.left + dx, outer.left),
      top: Math.max(clip.top + dy, outer.top),
      right: Math.min(clip.right + dx, outer.right),
      bottom: Math.min(clip.bottom + dy, outer.bottom),
      round: clip.round,
    };
    shifted.set(place + k, [seen, drawn]);
    if (drawn.round === 0) {
      places.add(x + dx, y + dy, scale, seen, isMoving, much);
      continue;
    }
    const scroller = part.list.scrollers[place + k - 1];
    const up = scroller === undefined ? place : (part.list.cells[scroller] as Cell).place;
    const row = places.add(x + dx, y + dy, scale, drawn, isMoving, much);
    const parent = shifted.get(up);
    const [key, base, baseDrawn, baseRow] = parent
      ? [parent, parent[0], parent[1], first + own + up - place]
      : [outerView, outer, outer.drawn ?? outer, first + place];
    if (isCutWithin(view.window, base, baseDrawn)) {
      pending.push([row, key, base]);
    } else {
      places.around(row, baseRow);
    }
  }
}
