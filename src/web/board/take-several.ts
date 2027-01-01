// A pull that is about several at once: it carries all that are selected, or draws a frame around some more. With a mouse, free
// ground is for that. A finger still pushes the board there, unless somebody has pressed "Several".
import { isOnBoard, isWords, joined, wordsCalled } from "#board/several";
import { isIn } from "#bones/address";
import type { Act } from "#web/board/act";
import { FINGER, isFull } from "#web/board/aim";
import { CarrySeveral } from "#web/board/carry-several";
import { Frame } from "#web/board/frame";
import type { Desk, Press } from "#web/board/press";
import type { Surface } from "#web/board/surface";

export { bring } from "#web/board/bring";
export { arrowFrom, take } from "#web/board/take";

/** What is below the hand, by the name that one selects it by. */
export const nameAt = ({ noted, target }: Pick<Press, "noted" | "target">): string | undefined =>
  noted === undefined ? target?.path : wordsCalled(noted);
/** Whether that is one of several that are selected, or lies in one of them. */
export function isAmong({ several }: Surface, press: Pick<Press, "noted" | "target">): boolean {
  const name = nameAt(press);
  return (
    name !== undefined && several.some((one) => one === name || (!isWords(name) && isIn(name, one)))
  );
}
/** Boxes stand in the order of their page. Only what lies on the board itself can be carried all at once. */
const canCarry = ({ several }: Surface): boolean => several.length > 0 && several.every(isOnBoard);

/** On a page that somebody is so near to, they mean what is in there. */
const pageIn = ({ target }: Press): string | undefined =>
  target && !target.isName && !target.isFar ? target.sheet.name : undefined;

/** Nothing comes back when it's only about one thing, as most pulls are, or when a hand pushes the board. */
export function takeSeveral(press: Press, surface: Surface, desk: Desk): Act | undefined {
  const { at, reach, isAdding = false } = press;
  if (!surface.canDraw || press.isDot) {
    return undefined;
  }
  if (surface.camera || nameAt(press) === undefined) {
    return frameFor(press, surface, desk);
  }
  const isInPage = pageIn(press) !== undefined;
  const isOwn = canCarry(surface) && isAmong(surface, press) && !isGround(press, surface);
  if (isOwn && (reach === FINGER || !isAdding || !isInPage)) {
    return new CarrySeveral(surface, surface.pointAt(at), reach);
  }
  return isAdding ? takeMore(press, surface) : undefined;
}
/** On free ground a finger pushes the board, and from the side every hand turns it. With Shift, both draw a frame. */
function frameFor(
  { at, reach, isAdding = false }: Press,
  surface: Surface,
  desk: Desk,
): Act | undefined {
  const isFinger = reach === FINGER;
  const says = isFinger ? "Two fingers push the board." : "Hold Space to move the board.";
  const how = { isMore: isAdding, onNothing: () => desk.sayOnce(says) };
  return isAdding || !(isFinger || surface.camera)
    ? new Frame(surface, surface.pointAt(at), how)
    : undefined;
}
/** With Shift, a pull in a page is a frame there. Whoever pulls something else takes it along with all the others. */
function takeMore(press: Press, surface: Surface): Act | undefined {
  const [from, page] = [surface.pointAt(press.at), pageIn(press)];
  if (page !== undefined) {
    return new Frame(surface, from, { page, isMore: true });
  }
  surface.take(joined(surface.names, [nameAt(press) ?? ""]));
  return canCarry(surface) ? new CarrySeveral(surface, from, press.reach) : undefined;
}
/** When one of them fills the window, a finger still has to push the board somewhere. */
const isGround = ({ reach, target, isAdding }: Press, surface: Surface): boolean =>
  reach === FINGER &&
  !isAdding &&
  target !== undefined &&
  target.path === target.sheet.name &&
  !target.isName &&
  isFull(surface, target.sheet);
