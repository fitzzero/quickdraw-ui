// Everything that a drawing says about one box, in the order in which one reads it: its name, what it is, what it says, how
// large it is and why, where it stands, and how it is. The editor shows that, and what stands in `adjust-*.ts` changes it.
import { entryAt, nameIn } from "#bones/address";
import type { Sits, Way } from "#bones/place";
import { canBeTable } from "#bones/resolve";
import { type Box, examplesOf, isOpenChoice, type Near, speaks } from "#bones/tree";
import {
  canTakeRest,
  columnOf,
  linesIn,
  type LinesNow,
  type Sized,
  sizedIn,
  type Stood,
  type There,
} from "#board/about-size";
import { type Could, couldBe, type State, statesOf } from "#board/become";
import { canHold, homeAt } from "#board/home";
import { cellAt, type Laid, numberOf, statesAt } from "#board/lay";
import { type Given, type InState, inStates } from "#board/states";
import { type Cell, isLifted, lacks } from "#engine/page";

export { type By, canTakeRest, columnOf, type LinesNow, type Stood } from "#board/about-size";
export { saysBy, type Sized, type There } from "#board/about-size";
export { hasState } from "#board/states";

/** Where a box stands in one direction. "fill" is all of the room there is. */
export type Stands = readonly [across: Sits, down: Sits];
/** What a box can look like, and how one sees it right now. Without a state, one sees what is always there. */
export type Looks = Pick<Given, "is" | "with" | "states">;
/** How the boxes in one follow each other. In a table, those are rows, and all of them line up. */
export type Order = "list" | "row" | "column" | "table";
/** Something that is so or not. */
export type Flag =
  | "wraps"
  | "many"
  | "rest"
  | "scrolls"
  | "from the end"
  | "over"
  | "several"
  | "example"
  | State;
export interface Flagged {
  readonly flag: Flag;
  /** The word that people read for it, and what that means where the word alone doesn't say so. */
  readonly says: string;
  readonly means?: string;
  readonly isOn: boolean;
  /** It can't be so where the box is. */
  readonly isOff: boolean;
}
export interface About {
  readonly path: string;
  readonly box: Box;
  readonly kinds: readonly Could[];
  /** Whether it says something, and not only its name. */
  readonly isSpoken: boolean;
  /** The words as the editor shows them, and the hint while none stand there. */
  readonly words: string;
  readonly wordsHint: string;
  /** Whether that is only an example. An open choice lists example options by itself. */
  readonly example: Flagged | undefined;
  /** How what is in it follows each other, and how it could. Nothing can be in some of them. */
  readonly order: Order | undefined;
  readonly orders: readonly Order[];
  readonly sizes: readonly [wide: Sized, high: Sized];
  /** For whoever writes in it. Only a field has any. */
  readonly lines: LinesNow | undefined;
  /** A page lies on the board, and stands in nothing. */
  readonly stands: Stands | undefined;
  readonly flags: readonly Flagged[];
  /** The states that it has, and the one that it shows right now. Something in which nothing can be has none, and neither has a part. */
  readonly looks: Looks | undefined;
  /** Those of the part that it shows, if there are any. */
  readonly shows: readonly InState[] | undefined;
  /** Those of the box around it. This one can be there in only one of them. */
  readonly states: readonly string[] | undefined;
  /** What has no place of its own here, in words. */
  readonly others: readonly string[];
}

/** Whatever isn't to be seen right now has no size and no place. */
export function thereIn(laid: Laid, path: string): There | undefined {
  const [at, box] = [numberOf(laid.page, path), entryAt(laid.tree, path)?.box];
  if (!laid.part.isThere[at] || !box) {
    return undefined;
  }
  const cell = cellAt(laid.page, at);
  const home = cell.up < 0 || isLifted(cell) ? undefined : homeAt(laid, cell.up);
  const kid = home?.kids.find((one) => one.cell.at === at);
  return {
    cell,
    box,
    ...(home && kid && { home, kid }),
    ...(cell.up < 0 && { least: laid.least }),
  };
}
export function aboutBox(laid: Laid, path: string): About | undefined {
  const there = thereIn(laid, path);
  if (!there) {
    return undefined;
  }
  const { cell, box } = there;
  const isPage = cell.up < 0;
  const holds = cell.holds || canHold(cell);
  const [order, orders] = ordersFor(box, holds);
  const isOpen = isOpenChoice(box);
  return {
    ...{ path, box, kinds: couldBe(laid.tree, path), isSpoken: speaks(box.kind) },
    words: box.kind === "choice" ? examplesOf(box).join("\n") : (box.words ?? ""),
    wordsHint: isOpen ? "One per line" : box.name,
    example: isOpen || box.moreWords !== undefined ? undefined : exampleOf(box),
    order,
    orders,
    sizes: [sizedIn(laid, there, 0), sizedIn(laid, there, 1)],
    lines: linesIn(laid, there),
    stands: isPage ? undefined : standsNow(there, columnOf(laid, cell) !== undefined),
    flags: flagsOf(there, holds, columnOf(laid, cell)),
    looks: looksOf(laid, cell),
    shows: inStates(laid.tree, box),
    states: isPage ? undefined : statesAround(laid, path),
    others: othersOf(box, cell),
  };
}

export const orderOf = ({ row, table }: Pick<Box, "row" | "table">): "row" | "column" | "table" =>
  table ? "table" : row ? "row" : "column";
export const choiceOrderOf = (box: Box): "list" | "row" | "column" =>
  box.row ? "row" : isOpenChoice(box) ? "column" : "list";
function ordersFor(box: Box, holds: boolean): readonly [Order | undefined, readonly Order[]] {
  if (box.same !== undefined) {
    return [undefined, []];
  }
  if (box.kind === "choice" && !holds) {
    return [choiceOrderOf(box), ["list", "row", "column"]];
  }
  if (!holds) {
    return [undefined, []];
  }
  return [orderOf(box), ["row", "column", ...(canBeTable(box) ? (["table"] as const) : [])]];
}
const NO_LOOKS: Looks = { is: undefined, states: [] };
/** Nothing can be in a field, but something can be wrong with it. And what one looks at in a part used again, one chooses in the part. */
function looksOf({ part }: Laid, cell: Cell): Looks | undefined {
  const own = statesAt(part, cell.at);
  return own?.isAgain ? undefined : (own ?? (canHold(cell) ? NO_LOOKS : undefined));
}
/** All states of the box around this one. */
export function statesAround({ page, part }: Laid, path: string): readonly string[] {
  const at = numberOf(page, path);
  return at < 0 ? [] : (statesAt(part, cellAt(page, at).within)?.states ?? []);
}

// --- where it stands, and how it is

/** Along the others, something stands behind the one before it, and that's the start. In a table, it has a column to fill. */
function standsNow({ cell, box, home }: There, isAsColumn: boolean): Stands {
  const spot = (way: Way): Sits => {
    const sits = cell.sits[way];
    if (sits !== "fill") {
      return sits;
    }
    const isAlong = home?.along === way && !cell.column;
    const isFull = isAlong ? box.rest === true : cell.size[way] < 0 || (way === 0 && isAsColumn);
    return isFull ? "fill" : "start";
  };
  return [spot(0), spot(1)];
}
export const isFlagged = (box: Box, flag: Flag): boolean =>
  flag === "from the end" ? box.scrolls === flag : box[flag] !== undefined;
function flagsOf(
  { cell, box, home }: There,
  holds: boolean,
  column: Stood | undefined,
): readonly Flagged[] {
  const isPage = cell.up < 0;
  const flag = (name: Flag, says: string, isOff = false): Flagged => {
    // In a table, it's the column of a box that takes the rest.
    const isOn = name === "rest" && cell.column ? cell.column.isRest : isFlagged(cell.box, name);
    // What a part says about itself, nobody can take away where it's used again.
    return { flag: name, says, isOn, isOff: isOff || (isOn && !isFlagged(box, name)) };
  };
  const hasRest = column
    ? column.isTeller && column.canRest
    : home !== undefined && canTakeRest(home);
  return [
    ...(canWrapRow(cell, holds) ? [flag("wraps", "Wraps")] : []),
    ...(isPage
      ? []
      : [
          { ...flag("many", "Many"), means: "One of many" },
          flag("rest", "Takes the rest", !box.rest && !hasRest),
        ]),
    ...scrollFlags(cell, holds && !isPage, flag),
    ...(isPage ? [] : [flag("over", "On top")]),
    ...(!holds && cell.box.kind === "choice"
      ? [{ ...flag("several", "Several"), means: "More than one can be chosen" }]
      : []),
    ...statesOf(box).map(({ state, says }) => flag(state, says)),
  ];
}
const canWrapRow = ({ box }: Cell, holds: boolean): boolean =>
  Boolean(box.row && (holds || isOpenChoice(box)));
const scrollFlags = (
  { box }: Cell,
  canScroll: boolean,
  flag: (name: Flag, says: string) => Flagged,
): readonly Flagged[] => [
  ...(canScroll ? [flag("scrolls", "Scrolls")] : []),
  ...(canScroll && box.scrolls
    ? [
        {
          ...flag("from the end", "From the end"),
          means: "It opens at its last entry, as a chat does",
        },
      ]
    : []),
];
/** Whatever says nothing yet gets its words from the app anyway. */
const exampleOf = ({ words, example }: Box): Flagged => ({
  ...{ flag: "example", says: "Only an example", means: "In the app, the real words stand here" },
  ...{ isOn: example === true, isOff: words === undefined },
});
/** What only a drawing in depth says, or code, which part this one repeats, and which field a text is for. */
function othersOf(box: Box, cell: Cell): readonly string[] {
  const { thick, turned, near = [], over, placed, for: field } = box;
  const side = ({ side: where, to, by }: Near): string =>
    `${by === undefined ? "" : `${by} `}${where} ${to}${lacks(cell, where) ? ", which isn't on this page" : ""}`;
  return [
    ...(thick === undefined ? [] : [`${thick} thick`]),
    ...(turned === undefined
      ? []
      : [`turned ${Math.abs(turned)} ${turned > 0 ? "left" : "right"}`]),
    ...(placed ? ["placed by code"] : []),
    ...near.map(side),
    ...(over?.includes(".") ? [`over ${over}`] : []),
    ...(field === undefined ? [] : [`for ${nameIn(field)}`]),
  ];
}
