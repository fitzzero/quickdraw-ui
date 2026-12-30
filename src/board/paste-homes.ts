// Into which box each box of a pasted drawing goes.
import { clipHere, clipOf } from "#board/clip";
import { mapBox, now } from "#board/follow";
import { canHold } from "#board/home";
import type { Read } from "#board/paste-read";
import { NO_STATES, type States, statesNow } from "#board/states";
import { around, entryAt, seek } from "#bones/address";
import type { Where } from "#bones/edit";
import { pointsOf } from "#bones/resolve";
import { readRows, rowsIn } from "#bones/text";
import { type Box, entriesOf, isPart, isSame, packedStates, type Tree } from "#bones/tree";

/** Into which box one goes, last or behind one that is in there. "" is the board itself. */
export interface Home {
  readonly into: string;
  readonly place?: Where;
  /** The state that it's meant for there: the one that somebody looks at, or that of the box that it's a copy of. */
  readonly state?: Box["onlyIn"];
}
/** The box that is selected, the page below the mouse, and which states somebody looks at. */
export interface Aim {
  readonly into?: string | undefined;
  /** Several are selected, and this is the last one of them. What somebody pastes goes behind it. */
  readonly behind?: string | undefined;
  readonly below?: string | undefined;
  readonly states?: States | undefined;
}
const BOARD: Home = { into: "" };
const pageOf = (path: string): string => path.split(".")[0] ?? path;

/**
 * A page lies on the board, and so does whatever lies over it. Something that lies over another box of the text goes where
 * that one goes. Everything else goes into the box that is selected, or into the page below the mouse. When that one can't
 * hold anything, it goes behind it.
 */
export function homeFor(tree: Tree, box: Box, read: Read, aim: Aim): Home {
  const own = tiedTo(box, read);
  const into = own.kind === "screen" ? undefined : boxFor(tree, own, read, aim);
  const there = into === undefined ? undefined : entryAt(tree, into)?.box;
  if (into === undefined || !there) {
    return BOARD;
  }
  const shownIn = (path: string): Box["onlyIn"] =>
    packedStates(statesNow(tree, aim.states ?? NO_STATES, path));
  const isCopy = into === aim.behind || isAgain(tree, into, read.raw);
  if (!isCopy && canHold({ box: there, holds: there.inside !== undefined })) {
    return { into, state: shownIn(into) };
  }
  const home = around(into);
  return { into: home, place: { after: into }, state: isCopy ? there.onlyIn : shownIn(home) };
}
/** The box of the text at the end of all that this one lies over or stands beside, or the box itself. */
function tiedTo(box: Box, read: Read, before: readonly Box[] = []): Box {
  const [to] = pointsOf(box).filter((one) => one.as !== "same" && !one.to.startsWith("/"));
  const other = to && read.tree.boxes.find(({ name }) => name === pageOf(to.to));
  return other && other !== box && !before.includes(other)
    ? tiedTo(other, read, [...before, box])
    : box;
}
/** The box that it goes into. A part of a back end has no place on a screen. */
function boxFor(
  tree: Tree,
  box: Box,
  read: Read,
  { into, behind, below }: Aim,
): string | undefined {
  const all = [behind, into, pageUnder(tree, box, read), below];
  const found = all.find((path) => path !== undefined && entryAt(tree, path));
  const isScreen = found !== undefined && entryAt(tree, pageOf(found))?.box.kind === "screen";
  return isScreen && entriesOf(box).some((entry) => isPart(entry.box.kind)) ? undefined : found;
}
/**
 * The page that it lies on, when somebody has written that. What comes from another place on this board can go
 * anywhere.
 */
function pageUnder(tree: Tree, box: Box, { loose }: Read): string | undefined {
  const over = box.over ?? loose.get(box.name)?.over ?? "/";
  const found = over.startsWith("/") ? undefined : seek(tree, over);
  return typeof found === "object" ? pageOf(found.path) : undefined;
}
/** Whether somebody pastes what is selected once more. Its copies differ from it only by the number in their names. */
function isAgain(tree: Tree, path: string, [box, ...more]: readonly Box[]): boolean {
  if (!box || more.length > 0) {
    return false;
  }
  const unnamed = (one: Box): Box => {
    const moved = new Map([[one.name, "-"]]);
    return { ...mapBox(one, (address) => now(address, moved)), name: "-" };
  };
  return [clipHere, clipOf].some((clip) => {
    const [own] = readRows(rowsIn(clip(tree, path)), () => {}).boxes;
    return own !== undefined && isSame(unnamed(own), unnamed(box));
  });
}
