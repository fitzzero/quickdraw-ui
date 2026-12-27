// A pull that is about several at once: it carries all that are selected, or draws a frame around some more. With a mouse, free
// ground is for that. A finger still pushes the board there, unless somebody has pressed "Several".
import { isWords, joined, wordsCalled } from "#board/several";
import { isIn } from "#bones/address";
import type { Act } from "#web/board/act";
import { FINGER } from "#web/board/aim";
import { CarrySeveral } from "#web/board/carry-several";
import { Frame } from "#web/board/frame";
import type { Desk, Press } from "#web/board/press";
import type { Surface } from "#web/board/surface";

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
const canCarry = ({ several }: Surface): boolean =>
  several.length > 0 && !several.some((name) => !isWords(name) && name.includes("."));

/** On a page that somebody is so near to, they mean what is in there. */
const pageIn = ({ target }: Press): string | undefined =>
  target && !target.isName && !target.isFar ? target.sheet.name : undefined;

/** Nothing comes back when it's only about one thing, as most pulls are, or when a finger pushes the board. */
export function takeSeveral(press: Press, surface: Surface, desk: Desk): Act | undefined {
  const { at, reach, isAdding = false } = press;
  const [from, isFinger, page] = [surface.pointAt(at), reach === FINGER, pageIn(press)];
  if (!surface.canDraw || press.isDot) {
    return undefined;
  }
  if (nameAt(press) === undefined) {
    const says = isFinger ? "Two fingers push the board." : "Hold Space to move the board.";
    const how = { isMore: isAdding, onNothing: () => desk.sayOnce(says) };
    return isFinger && !isAdding ? undefined : new Frame(surface, from, how);
  }
  const isOwn = canCarry(surface) && isAmong(surface, press);
  if (isOwn && (isFinger || !isAdding || page === undefined)) {
    return new CarrySeveral(surface, from, reach);
  }
  return isAdding ? takeMore(press, surface, page) : undefined;
}
/** With Shift, a pull in a page is a frame there. Whoever pulls something else takes it along with all the others. */
function takeMore(press: Press, surface: Surface, page: string | undefined): Act | undefined {
  const from = surface.pointAt(press.at);
  if (page !== undefined) {
    return new Frame(surface, from, { page, isMore: true });
  }
  surface.take(joined(surface.names, [nameAt(press) ?? ""]));
  return canCarry(surface) ? new CarrySeveral(surface, from, press.reach) : undefined;
}
