// What a hand means from the side: whatever one sees there. All of it stands at one height or another above the board, or
// below it, and the painter draws it from there up. So it's the last thing that is drawn at this point.
import type { Point, Rect } from "#board/rect";
import { paneFrom } from "#board/turn";
import { turnAt } from "#board/under";
import { isFarFor, type Measure, noteAt, type Reach } from "#web/board/aim";
import { drawnAt, type Slab, slabAt } from "#web/board/aim-slabs";
import { arrowBy, HEIGHT } from "#web/board/arrow-words";
import { coversIn, standsFor } from "#web/board/covers";
import type { Press } from "#web/board/press";
import type { Surface } from "#web/board/surface";
import { statesAmong, type Title, titleAt, titlesOn } from "#web/board/titles";

/** At most one of the last five is there. Beside a word on an edge or an arrow, `target` is the box there, or the page. */
export type Meant = Pick<Press, "target" | "noted" | "led" | "state" | "sign" | "look">;
/** The board itself, with the words on it. One sees through it to whatever is drawn before that. */
const BOARD = drawnAt(0);
/** The lines of the arrows come right before whatever is as high as they lie. */
const LINES = drawnAt(HEIGHT);
/** On a box or on words, a hand only means a line when it's right on it. So far beside its middle, that's still so. */
const ON_LINE = 2;

/** Nobody says something about an arrow, or adds one to others. Whoever does that means what is below, without `hasArrows`. */
export function meantAside(
  surface: Surface,
  at: Point,
  reach: Reach,
  measure: Measure,
  hasArrows = true,
): Meant {
  const seen = slabAt(surface, at, reach, measure);
  const flat = seen && seen.when >= BOARD ? undefined : flatAt(surface, at, reach, measure);
  const isFlat = (flat?.target ?? flat?.noted) !== undefined;
  const slab = isFlat ? undefined : seen;
  const below = slab ? onSlab(surface, slab) : (flat ?? { target: undefined });
  const arrow = hasArrows ? arrowBy(surface, at, reach.near + 2) : undefined;
  const isLed =
    arrow && (arrow.words ? !isHidden(surface, arrow.words, slab) : isOver(arrow.far, slab, below));
  return isLed ? { target: below.target, led: arrow.name } : below;
}
/** What an arrow says lies over all layers. But where a page floats above that, it's drawn before the lowest such page. */
function isHidden(surface: Surface, words: Rect, slab?: Slab): boolean {
  const { inPicture, camera, view, pane } = surface;
  if (!slab || !camera) {
    return false;
  }
  const { from, hides } = coversIn({ sheets: inPicture, view, camera }, pane, standsFor(surface));
  return slab.when >= drawnAt(from) && hides(words);
}
/**
 * Whether one means a line that is so far beside this point, and not what is below it. The bare board and the free room of a
 * page are so large that one can press them anywhere else. But boxes and words are small. As from the front, words on the
 * board also count from a bit beside them.
 */
function isOver(far: number, slab: Slab | undefined, { target, noted }: Meant): boolean {
  const isCovered = slab !== undefined && slab.when >= LINES;
  const isFree = slab ? slab.isFree : (target ?? noted) === undefined;
  return !isCovered && (isFree || far <= ON_LINE);
}
/** A box, a state or the sign on its edge, or a look of a part. */
function onSlab({ library }: Surface, { sheet, path, target, turn, isSign }: Slab): Meant {
  const look = library?.all.find((one) => one === sheet);
  return {
    ...{ target: look ? undefined : target, look },
    ...(turn && { state: { path, ...turn } }),
    ...(isSign && { sign: path }),
  };
}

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
