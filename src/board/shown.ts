// The boxes of one page on a board: their numbers and their addresses, which of them are there right now, and what they
// say. That depends on what somebody looks at: which state each box shows, and what lies on top.
import { isIn, join, nameIn, partAt } from "#bones/address";
import type { Needed } from "#bones/needs";
import { type Box, packedStates, speaks, statesOf, type Tree } from "#bones/tree";
import type { Rect } from "#board/rect";
import { type Given, givenFor, isThereIn, NO_STATES, type States } from "#board/states";
import { newPart, type Part } from "#engine/given";
import { type Cell, isLifted, type Page, prepareFor, wordsOf } from "#engine/page";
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
  const all = prepareFor(tree, top.name, skin, nothingFor(top));
  const given = givenOn(tree, all, states);
  const page = withRoom(all, given);
  const part = { ...newPart(page), given };
  show(page, part, over);
  return [page, part];
}

/** Code gives nothing to a page on a board. Said like this, the engine needn't look the page up. */
const nothingFor = (box: Box): Needed => ({
  ...{ key: box.name, box, entry: { box, path: box.name } },
  ...{ own: [], states: [], isMaybe: false, isOptional: false, inside: [] },
});

// --- which states the boxes show

/** What the board knows about the states of a box. Nothing comes back for one that has none. */
export const statesAt = ({ given }: Pick<Part, "given">, at: number): Given | undefined =>
  given[at] as Given | undefined;
/** The state that a box shows, if it shows one, or all that hold there at once. For a new box in there, that's what it says. */
export function stateAt(part: Pick<Part, "given">, at: number): Box["onlyIn"] {
  const { is, with: others = [] } = statesAt(part, at) ?? {};
  return is === undefined ? undefined : packedStates([...others, is]);
}

function givenOn(tree: Tree, page: Page, states: States): (Given | undefined)[] {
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
  for (const { within, box } of page.cells) {
    if (within >= 0) {
      (inside[within] ??= []).push(box);
    }
  }
  const given: (Given | undefined)[] = [];
  for (const { at } of page.cells) {
    const all = inside[at] ?? [];
    const shown = states.size > 0 ? states.get(writtenAt(at)) : undefined;
    const own = shown || all.some(({ onlyIn }) => onlyIn) ? givenFor(all, shown) : undefined;
    if (own) {
      given[at] = isAgain(page, at) ? { ...own, isAgain: true } : own;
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
function withRoom(page: Page, given: readonly (Given | undefined)[]): Page {
  const isEmptied = ({ at, holds }: Cell): boolean => {
    const now = given[at];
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
    if (!isLifted(cell)) {
      return box.onlyIn === undefined || isThereIn(statesAt(part, up) ?? {}, box);
    }
    const path = pathOf(page, at);
    const isOver = tops.some((one) => isIn(one, path));
    return isOver || (isShown(within) && isAllOfState(page, part, cell));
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
const isAllOfState = (page: Page, part: Part, { within, box }: Cell): boolean => {
  const states = statesOf(box);
  const isOfIt = (kid: Cell): boolean => states.every((one) => statesOf(kid.box).includes(one));
  return (
    states.length > 0 &&
    isThereIn(statesAt(part, within) ?? {}, box) &&
    !insideOf(page, within).some(isOfIt)
  );
};

const saysOf = (box: Box): string => box.words ?? (speaks(box.kind) ? box.name : wordsOf(box));
