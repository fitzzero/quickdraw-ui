// The boxes of one page on a board: their numbers and their addresses, which of them are there right now, and what they
// say. That depends on what somebody looks at: which state each box shows, and what lies on top.
import { isIn, join, nameIn, partAt } from "#bones/address";
import { type Box, isMistake, packedStates, speaks, statesOf, type Tree, WRONG } from "#bones/tree";
import { bringThem } from "#board/kits";
import type { Rect } from "#board/rect";
import {
  type Given,
  givenFor,
  hasState,
  isThereIn,
  NO_STATES,
  type States,
  statesFrom,
} from "#board/states";
import { type Says, saysOf as saidIn, startOf } from "#engine/columns";
import { isWrong, newPart, type Part } from "#engine/given";
import { type Cell, isLifted, type Page, prepareFor, wordsOf } from "#engine/page";
import type { Table } from "#engine/table-kit";
import type { Skin } from "#skin/skin";

// --- the boxes, by their numbers

export const cellAt = ({ cells }: Page, at: number): Cell => cells[at] as Cell;
export const rectOf = ({ x, y, w, h }: Part, at: number): Rect => ({
  x: x[at] ?? 0,
  y: y[at] ?? 0,
  wide: w[at] ?? 0,
  high: h[at] ?? 0,
});
/** The address of a box. In a part used again, it's the address that the box would have. */
export function pathOf(page: Page, at: number): string {
  const { within, box } = cellAt(page, at);
  return within < 0 ? page.screen : join(pathOf(page, within), box.name);
}
/** The number of the box at this address, or -1. */
export function numberOf(page: Page, path: string): number {
  const name = nameIn(path);
  return page.cells.findIndex(({ at, box }) => box.name === name && pathOf(page, at) === path);
}

/** What stands in a box, shown or not. What lies on top isn't among them. */
export function insideOf(page: Page, at: number): readonly Cell[] {
  const inside: Cell[] = [];
  for (let k = at + 1; k < cellAt(page, at).end; k = cellAt(page, k).end) {
    if (!isLifted(cellAt(page, k))) {
      inside.push(cellAt(page, k));
    }
  }
  return inside;
}

// --- the rows of a table

/** Whether a box is as wide as the table around it, whatever it says itself: a row, or a box with some of them in it. */
export const isAsTable = ({ lined, isBetween }: Pick<Cell, "lined" | "isBetween">): boolean =>
  lined !== undefined || isBetween === true;
/** The table in whose rows a box stands. That can be a few boxes further out. */
export function tableOf(page: Page, cell: Cell): (Cell & { readonly table: Table }) | undefined {
  for (let { up } = cell; cell.column && up >= 0; up = cellAt(page, up).up) {
    const around = cellAt(page, up);
    if (around.table) {
      return { ...around, table: around.table };
    }
  }
  return undefined;
}
/** What the drawing says about the column of such a box. */
export function saidOfColumn(page: Page, part: Part, cell: Cell): Says {
  const table = tableOf(page, cell);
  const { counts } = (table && part.columns?.get(table.at)) ?? {};
  return table && counts && saidIn(part, table, counts)[startOf(cell, counts)];
}

// --- what somebody looks at

/** What somebody looks at on a page. */
export interface Looking {
  /** The address of what lies on top and is shown right now. Nothing else that lies on top is. */
  readonly over?: string | undefined;
  /** What they have chosen for the boxes that have states. One that isn't in there chooses by itself. */
  readonly states?: States;
}
/** This page as they see it. Nothing in it has a place yet. */
export function shownOn(
  tree: Tree,
  top: Box,
  { skin, over, states = NO_STATES }: Looking & { readonly skin: Skin },
): readonly [page: Page, part: Part] {
  bringThem();
  const all = prepareFor(tree, top.name, skin, null, { box: top, path: top.name });
  const given = givenOn(tree, all, states);
  const page = withRoom(all, given);
  const part = { ...newPart(page), given };
  show(page, part, over);
  return [page, part];
}

// --- which states the boxes show

/** What a field gets with which something is always wrong here. Nobody chooses that, so it says no states. */
interface WrongHere {
  readonly wrong: true;
  readonly states?: undefined;
}
const WRONG_HERE: WrongHere = { wrong: true };
type Gives = Given | WrongHere | undefined;
/** What the board knows about the states of a box. Nothing comes back for one that has none, or for which nobody can choose any. */
export function statesAt({ given }: Pick<Part, "given">, at: number): Given | undefined {
  const own = given[at] as Gives;
  return own?.states && own;
}
/** The state that a box shows, if it shows one, or all that hold there at once. For a new box in there, that's what it says. */
export function stateAt(part: Pick<Part, "given">, at: number): Box["onlyIn"] {
  const { is, with: others = [] } = statesAt(part, at) ?? {};
  return is === undefined ? undefined : packedStates([...others, is]);
}

function givenOn(tree: Tree, page: Page, states: States): Gives[] {
  const paths: string[] = [];
  // What stands in a part used again is written only there. So there it has its state, too.
  const writtenAt = (at: number): string =>
    (paths[at] ??= partAt(tree, pathIn(at), cellAt(page, at).box));
  const pathIn = (at: number): string => {
    const { within, box } = cellAt(page, at);
    return within < 0 ? page.screen : join(writtenAt(within), box.name);
  };
  // A hand that looks for a place asks for this again and again. Most boxes have no states.
  const inside: Box[][] = [];
  // Where one always sees a part in the same state, it doesn't matter what somebody looks at in the part itself.
  const set = new Set<number>();
  for (const { within, box, always } of page.cells) {
    if (within >= 0) {
      (inside[within] ??= []).push(box);
    }
    if (always) {
      set.add(within);
    }
  }
  const givenTo = ({ at, within, texts = [] }: Cell): Given | undefined => {
    const faults = statesFrom(texts.map((one) => cellAt(page, one).box));
    const all = [...(inside[at] ?? []), ...faults];
    // What is wrong with a field is said beside it, and not in the part that it can be.
    const [path, home] = faults.length > 0 ? [pathIn, within] : [writtenAt, at];
    const shown = states.size > 0 && !set.has(at) ? states.get(path(at)) : undefined;
    const own = shown || all.some(({ onlyIn }) => onlyIn) ? givenFor(all, shown) : undefined;
    const isNow = own !== undefined && faults.length > 0 && hasState(own, WRONG);
    return (
      own && {
        ...own,
        ...(isNow && { wrong: true }),
        ...(isAgain(page, home) && { isAgain: true }),
      }
    );
  };
  const given: Gives[] = [];
  for (const cell of page.cells) {
    const own = cell.isWrong ? WRONG_HERE : givenTo(cell);
    if (own) {
      given[cell.at] = own;
    }
  }
  return given;
}
/** Whether a box is a part used again, or stands in one. */
export const isAgain = (page: Page, at: number): boolean =>
  at >= 0 && (cellAt(page, at).box.same !== undefined || isAgain(page, cellAt(page, at).within));

/** Nobody could draw in a box that is only as high as its padding. */
const ROOMY = 72;
/** A box can have a state in which nothing is yet. It keeps some room then, for the first thing in there. */
function withRoom(page: Page, given: Gives[]): Page {
  const isEmptied = ({ at, holds }: Cell): boolean => {
    const now = statesAt({ given }, at);
    return (
      holds &&
      now?.is !== undefined &&
      insideOf(page, at).every(({ box }) => box.onlyIn !== undefined && !isThereIn(now, box))
    );
  };
  return page.cells.some(isEmptied)
    ? {
        ...page,
        cells: page.cells.map((cell) => (isEmptied(cell) ? { ...cell, least: ROOMY } : cell)),
      }
    : page;
}

// --- what is there, and what it says

function show(page: Page, part: Part, over: string | undefined): void {
  const { isThere, words } = part;
  const tops = topsFor(page, over);
  const isShown = (at: number): boolean => (isThere[at] ??= isNow(cellAt(page, at)));
  const isNow = (cell: Cell): boolean => {
    const { at, up, within, box } = cell;
    // The page itself is always there, whatever it says. It isn't in anything that could have a state.
    if (up < 0 || !isShown(up)) {
      return up < 0;
    }
    const isMeant = !isMistake(box) || isWrong(part.given[cell.field ?? -1]);
    if (!isLifted(cell)) {
      return box.onlyIn === undefined || (isMeant && isThereIn(statesAt(part, up) ?? {}, box));
    }
    const path = pathOf(page, at);
    const isOver = tops.some((one) => isIn(one, path));
    const isIt = isMistake(box) ? isMeant : isAllOfState(page, part, cell);
    return isOver || (isShown(within) && isIt);
  };
  for (const { at, box, holds } of page.cells) {
    isThere[at] = isShown(at);
    words[at] = holds ? "" : saysOf(box);
  }
}
/** What somebody looks at on top, and the boxes that it stands at. A button can be in a dialog, and one sees that, too. */
function topsFor(page: Page, over: string | undefined): readonly string[] {
  const paths = over === undefined ? [] : [over];
  for (const path of paths) {
    for (let at = numberOf(page, path); at >= 0; at = cellAt(page, at).up) {
      const homes = cellAt(page, at).stands?.map((one) => pathOf(page, one.at[0])) ?? [];
      paths.push(...homes.filter((one) => !paths.includes(one)));
    }
  }
  return paths;
}
/** A state can be nothing but something on top, such as "Connection lost". Then that's what one sees of it. */
const isAllOfState = (page: Page, part: Part, cell: Cell): boolean => {
  const states = drawnFor(cell);
  const isOfIt = (kid: Cell): boolean => states.every((one) => drawnFor(kid).includes(one));
  return (
    states.length > 0 &&
    isThereIn(statesAt(part, cell.within) ?? {}, cell.box) &&
    !insideOf(page, cell.within).some(isOfIt)
  );
};
/** The states for which somebody has drawn a box. This page can always show it in them, and then its own box says none. */
const drawnFor = ({ box, always = [] }: Cell): readonly string[] => [...statesOf(box), ...always];

const saysOf = (box: Box): string => box.words ?? (speaks(box.kind) ? box.name : wordsOf(box));
