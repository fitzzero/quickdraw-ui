// What a hand means from the side: whatever one sees there. All of it stands at one height or another above the board, and
// the painter draws it from the board up. So it's the last thing that is drawn at this point.
import type { Point } from "#board/rect";
import { paneFrom } from "#board/turn";
import { turnAt } from "#board/under";
import { STEP } from "#engine/heights";
import { isFarFor, type Measure, noteAt, type Reach } from "#web/board/aim";
import { drawnAt, type Slab, slabAt } from "#web/board/aim-slabs";
import { arrowBy } from "#web/board/arrow-words";
import type { Press } from "#web/board/press";
import type { Surface } from "#web/board/surface";
import { statesAmong, type Title, titleAt, titlesOn } from "#web/board/titles";

/** At most one of the last five is there. Beside a word on an edge or an arrow, `target` is the box there. */
export type Meant = Pick<Press, "target" | "noted" | "led" | "state" | "sign" | "look">;
/** The lines of the arrows come right before whatever begins as high as they lie. */
const LINES = drawnAt(STEP) - 0.5;
/** On a box or on words, a hand only means a line when it's right on it. So far beside its middle, that's still so. */
const ON_LINE = 2;

export function meantAside(surface: Surface, at: Point, reach: Reach, measure: Measure): Meant {
  const slab = slabAt(surface, at, reach, measure);
  const look = slab && surface.library?.all.find((one) => one === slab.sheet);
  const target = look ? undefined : slab?.target;
  const arrow = arrowBy(surface, at, reach.near + 2);
  if (arrow && (arrow.isByWords || isOver(slab, arrow.far))) {
    return { target, led: arrow.name };
  }
  if (!slab) {
    return flatAt(surface, at, reach, measure);
  }
  const { path, turn, isSign } = slab;
  return { target, look, ...(turn && { state: { path, ...turn } }), ...(isSign && { sign: path }) };
}
/**
 * Whether one means a line that is so far beside this point, and not what is below it. A page is so large that one can press
 * it anywhere else. But whatever lies flat on it is small.
 */
const isOver = (slab: Slab | undefined, far: number): boolean =>
  !slab || (slab.when < LINES && ((slab.isPage && !slab.target.isFar) || far <= ON_LINE));

/** What lies flat on the board, where no page is: a sentence, the name of a page, or something that stands beside that. */
function flatAt(surface: Surface, at: Point, reach: Reach, { titles }: Measure): Meant {
  const noted = noteAt(surface, at, reach);
  if (noted !== undefined) {
    return { target: undefined, noted };
  }
  const { near, least } = reach;
  const [hand, names] = titlesFrom(surface, at, titles);
  for (const [k, sheet] of surface.sheets.all.entries()) {
    const [own, isFar] = [names[k] ?? [], isFarFor(surface, least, sheet)];
    const turn = isFar ? undefined : turnAt(statesAmong(own), hand, { reach: near, least });
    const title = titleAt(own, hand, near);
    if (turn ?? title) {
      const { name } = sheet;
      const which = { path: title?.path ?? name, isLooks: title?.isLooks };
      const target = { sheet, isThing: true, isName: true, isFar, ...which };
      return { target, ...(turn && { state: { path: name, ...turn } }) };
    }
  }
  return { target: undefined };
}
/** From the side, one sees far over the board. So these are the names in a flat window that is as large, and the hand there. */
function titlesFrom(
  surface: Surface,
  at: Point,
  titles: Measure["titles"],
): readonly [hand: Point, names: readonly (readonly Title[])[]] {
  const { pane, camera } = surface;
  const flat = camera ? paneFrom(camera, pane, 0) : pane;
  const [x, y] = surface.flat(at);
  let names: readonly (readonly Title[])[] = [];
  surface.within(flat, () => {
    names = titlesOn(surface, titles);
  });
  return [[x + (flat.wide - pane.wide) / 2, y + (flat.high - pane.high) / 2], names];
}
