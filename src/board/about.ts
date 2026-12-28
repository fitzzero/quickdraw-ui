// Everything that a drawing says about one box, in the order in which one reads it: its name, what it is, what it says, how
// large it is and why, where it stands, and how it is. The editor shows that, and what stands in `adjust-*.ts` changes it.
import { entryAt } from "#bones/address";
import type { Sits, Way } from "#bones/place";
import { statesWithin } from "#bones/shown-as";
import { asOf, type Box, type Near, speaks, type Tree } from "#bones/tree";
import {
  canTakeRest,
  linesIn,
  type LinesNow,
  type Sized,
  sizedIn,
  type There,
} from "#board/about-size";
import { type Could, couldBe, type State, statesOf } from "#board/become";
import { canHold, homeAt } from "#board/home";
import { cellAt, type Laid, numberOf, statesAt } from "#board/lay";
import { type Cell, isLifted, lacks } from "#engine/page";

export { type By, byIn, canTakeRest, hasContent, type LinesNow } from "#board/about-size";
export { saysBy, type Sized, type There } from "#board/about-size";

/** Where a box stands in one direction. "fill" is all of the room there is. */
export type Stands = readonly [across: Sits, down: Sits];
/** What a box can look like, and how one sees it right now. Without a state, one sees what is always there. */
export interface Looks {
  readonly is: string | undefined;
  readonly states: readonly string[];
}
/** A state of the part that a box shows. */
export interface InState {
  readonly state: string;
  /** One always sees the part in it here. */
  readonly isOn: boolean;
  /** Nobody draws it any more, or nobody has yet. So one doesn't see anything of it. */
  readonly isLost: boolean;
}
/** Something that is so or not. */
export type Flag = "many" | "rest" | "scrolls" | "from the end" | "over" | "example" | State;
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
  /** Whether that is only an example. */
  readonly example: Flagged;
  /** Whether what is in it goes from left to right. Nothing can be in some of them. */
  readonly isRow: boolean | undefined;
  readonly sizes: readonly [wide: Sized, high: Sized];
  /** For whoever writes in it. Only a field has any. */
  readonly lines: LinesNow | undefined;
  /** A page lies on the board, and stands in nothing. */
  readonly stands: Stands | undefined;
  readonly flags: readonly Flagged[];
  /** The states that it has, and the one that it shows right now. Something in which nothing can be has none. */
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
  return {
    ...{ path, box, kinds: couldBe(laid.tree, path), isSpoken: speaks(box.kind) },
    example: exampleOf(box),
    isRow: holds && box.same === undefined ? box.row === true : undefined,
    sizes: [sizedIn(laid, there, 0), sizedIn(laid, there, 1)],
    lines: linesIn(laid, there),
    stands: isPage ? undefined : standsNow(there),
    flags: flagsOf(there, holds),
    looks: canHold(cell) ? (statesAt(laid.part, cell.at) ?? NO_LOOKS) : undefined,
    shows: showsOf(laid.tree, box),
    states: isPage ? undefined : statesAround(laid, path),
    others: othersOf(box, cell),
  };
}

const NO_LOOKS: Looks = { is: undefined, states: [] };
function showsOf(tree: Tree, box: Box): About["shows"] {
  const [now, known] = [asOf(box), box.same === undefined ? [] : statesWithin(tree, box)];
  const all = [...new Set([...known, ...now])];
  return all.length === 0
    ? undefined
    : all.map((state) => ({
        ...{ state, isOn: now.includes(state), isLost: !known.includes(state) },
      }));
}
/** All states of the box around this one. */
export function statesAround({ page, part }: Laid, path: string): readonly string[] {
  const at = numberOf(page, path);
  return at < 0 ? [] : (statesAt(part, cellAt(page, at).within)?.states ?? []);
}

// --- where it stands, and how it is

/** Along the others, something stands behind the one before it, and that's the start. */
function standsNow({ cell, box, home }: There): Stands {
  const spot = (way: Way): Sits => {
    const sits = cell.sits[way];
    if (sits !== "fill") {
      return sits;
    }
    const isAlong = home?.along === way;
    const isFull = isAlong ? box.rest === true : cell.size[way] < 0;
    return isFull ? "fill" : "start";
  };
  return [spot(0), spot(1)];
}
export const isFlagged = (box: Box, flag: Flag): boolean =>
  flag === "from the end" ? box.scrolls === flag : box[flag] !== undefined;
function flagsOf({ cell, box, home }: There, holds: boolean): readonly Flagged[] {
  const isPage = cell.up < 0;
  const flag = (name: Flag, says: string, isOff = false): Flagged => {
    const isOn = isFlagged(cell.box, name);
    // What a part says about itself, nobody can take away where it's used again.
    return { flag: name, says, isOn, isOff: isOff || (isOn && !isFlagged(box, name)) };
  };
  const hasRest = home !== undefined && canTakeRest(home);
  return [
    ...(isPage
      ? []
      : [
          { ...flag("many", "Many"), means: "One of many" },
          flag("rest", "Takes the rest", !box.rest && !hasRest),
        ]),
    ...(holds && !isPage ? [flag("scrolls", "Scrolls")] : []),
    ...(holds && !isPage && cell.box.scrolls
      ? [
          {
            ...flag("from the end", "From the end"),
            means: "It opens at its last entry, as a chat does",
          },
        ]
      : []),
    ...(isPage ? [] : [flag("over", "On top")]),
    ...statesOf(box).map(({ state, says }) => flag(state, says)),
  ];
}
/** Whatever says nothing yet gets its words from the app anyway. */
const exampleOf = ({ words, example }: Box): Flagged => ({
  ...{ flag: "example", says: "Only an example", means: "In the app, the real words stand here" },
  ...{ isOn: example === true, isOff: words === undefined },
});
/** What only a drawing in depth says, and which part this one repeats. */
function othersOf({ thick, turned, near = [], over }: Box, cell: Cell): readonly string[] {
  const side = ({ side: where, to, by }: Near): string =>
    `${by === undefined ? "" : `${by} `}${where} ${to}${lacks(cell, where) ? ", which isn't on this page" : ""}`;
  return [
    ...(thick === undefined ? [] : [`${thick} thick`]),
    ...(turned === undefined
      ? []
      : [`turned ${Math.abs(turned)} ${turned > 0 ? "left" : "right"}`]),
    ...near.map(side),
    ...(over?.includes(".") ? [`over ${over}`] : []),
  ];
}
