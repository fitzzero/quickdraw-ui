// What a hand takes that has chosen "Select": a box, a page, a sentence, an edge of what is selected, or the dot beside
// it. It takes that at once, and never draws.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { FINGER, isFull, type Reach, type Target } from "#web/board/aim";
import { Carry } from "#web/board/carry";
import { CarryWords } from "#web/board/carry-words";
import { DrawArrow } from "#web/board/draw-arrow";
import { PlacePage } from "#web/board/place";
import type { Desk, Find, Press } from "#web/board/press";
import { Stretching } from "#web/board/stretch";
import type { Surface } from "#web/board/surface";

/** An arrow from there. What a new one does, somebody types right after that. */
export function arrowFrom(from: string, surface: Surface, desk: Desk, find: Find): Act {
  const onDrawn = (name: string, isNew: boolean): void => {
    desk.made();
    if (isNew) {
      desk.change(name, true);
    }
  };
  return new DrawArrow(surface, from, onDrawn, find);
}

/** On free ground, there is nothing to take. */
export function take(press: Press, surface: Surface, desk: Desk, find: Find): Act | undefined {
  const { at, reach, target, edges, isDot, noted } = press;
  const { canDraw, picked = "" } = surface;
  if (!canDraw) {
    return undefined;
  }
  const from = surface.pointAt(at);
  if (isDot) {
    return arrowFrom(picked, surface, desk, find);
  }
  const words = surface.sentences.named(noted);
  if (words) {
    return new CarryWords(surface, words, from);
  }
  const page = surface.sheetNamed(picked.split(".")[0]);
  if (edges.length > 0 && page) {
    return new Stretching(surface, page, edges, from, reach);
  }
  if (!target || isGround(press, surface)) {
    return undefined;
  }
  const { sheet, path, isName } = target;
  if (isName || path === sheet.name) {
    surface.pick(path);
    return new PlacePage(surface, sheet, from, reach);
  }
  return lift(surface, target, from, reach);
}
/** Takes a box, whatever is in it. */
export function lift(surface: Surface, { sheet, path }: Target, from: Point, reach: Reach): Act {
  surface.pick(path, true);
  return new Carry(surface, sheet, path, from, reach);
}
/**
 * For a finger, a page from afar is as good as free ground, and so is one that fills the window. Otherwise there would
 * be no place left where it pushes the board.
 */
function isGround({ reach, target }: Press, surface: Surface): boolean {
  if (!target || reach !== FINGER) {
    return false;
  }
  const { sheet, path, isName, isFar } = target;
  return isFar === true || (path === sheet.name && !isName && isFull(surface, sheet));
}
