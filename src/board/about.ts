// Everything that a drawing says about one box, in the order in which one reads it: its name, what it is, what it says, how
// large it is and why, where it stands, and how it is. The editor shows that, and what stands in `adjust-*.ts` changes it.
import { entryAt } from "#bones/address";
import { isPicture, type Sits, type Way } from "#bones/place";
import { whyNoRest } from "#bones/resolve";
import { type Box, isPart, type Kind, type Near, speaks } from "#bones/tree";
import { isSmallCell } from "#board/again";
import { type Could, couldBe, type State, statesOf } from "#board/become";
import { canHold, type Home, homeAt } from "#board/home";
import {
  cellAt,
  type Kid,
  type Laid,
  type Least,
  leastOf,
  numberOf,
  rectOf,
  statesAt,
} from "#board/lay";
import { other, size } from "#board/rect";
import { type Cell, isLifted, lacks } from "#engine/page";

/** What makes a box as large as it is in one direction. A part can have that from the first page that shows it. */
export type By = "number" | "content" | "rest" | "fill" | "page";
/** The words for that. Wherever people read why something is so large, it's one of these. */
export function saysBy(by: By, kind?: Kind, page = ""): string {
  switch (by) {
    case "page":
      return `as on ${page}`;
    case "content":
      return speaks(kind) ? "as its words" : "as its content";
    case "rest":
      return "takes the rest";
    case "fill":
      return "fills";
    default:
      return "";
  }
}
export interface Sized {
  /** So many pixels it is right now, whatever makes it so large. */
  readonly now: number;
  readonly by: By;
  /** Whatever could make it so large there. */
  readonly could: readonly By[];
  /** The first page that shows it. */
  readonly page?: string;
}
/** Where a box stands in one direction. "fill" is all of the room there is. */
export type Stands = readonly [across: Sits, down: Sits];
/** What a box can look like, and how one sees it right now. Without a state, one sees what is always there. */
export interface Looks {
  readonly is: string | undefined;
  readonly states: readonly string[];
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
  /** A page lies on the board, and stands in nothing. */
  readonly stands: Stands | undefined;
  readonly flags: readonly Flagged[];
  /** The states that it has, and the one that it shows right now. Something in which nothing can be has none. */
  readonly looks: Looks | undefined;
  /** Those of the box around it. This one can be there in only one of them. */
  readonly states: readonly string[] | undefined;
  /** What has no place of its own here, in words. */
  readonly others: readonly string[];
}

/** A box, and the others that it stands among. A page has none, and neither has what lies on top. */
export interface There {
  readonly cell: Cell;
  readonly box: Box;
  /** Only for what lies on the board itself. */
  readonly least?: Least;
  readonly home?: Home;
  readonly kid?: Kid;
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
/** Whether it has a size by itself. An empty box and a picture have none. */
export const hasContent = ({ box: { kind }, holds }: Cell): boolean =>
  holds || speaks(kind) || isPart(kind);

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
    stands: isPage ? undefined : standsNow(there),
    flags: flagsOf(there, holds),
    looks: canHold(cell) ? (statesAt(laid.part, cell.at) ?? NO_LOOKS) : undefined,
    states: isPage ? undefined : statesAround(laid, path),
    others: othersOf(box, cell),
  };
}

const NO_LOOKS: Looks = { is: undefined, states: [] };
/** All states of the box around this one. */
export function statesAround({ page, part }: Laid, path: string): readonly string[] {
  const at = numberOf(page, path);
  return at < 0 ? [] : (statesAt(part, cellAt(page, at).within)?.states ?? []);
}

// --- how large it is

function sizedIn(laid: Laid, there: There, way: Way): Sized {
  const { cell } = there;
  const now = Math.round(size(rectOf(laid.part, cell.at), way));
  const by = byIn(there, way);
  const could = (["number", "page", "content", "fill", "rest"] as const).filter(
    (one) => one === by || couldBy(there, way, one),
  );
  const page = there.least?.page?.[way];
  return { now, by, could, ...(page !== undefined && { page }) };
}
export function byIn({ cell, box, home, least }: There, way: Way): By {
  if (home?.along === way && cell.box.rest) {
    return "rest";
  }
  if (cell.size[way] >= 0) {
    return "number";
  }
  if (cell.up < 0) {
    if (least?.page?.[way] !== undefined) {
      return "page";
    }
    // A page without a size is that of a phone. A part of a back end grows with what is in it.
    return (way === 0 ? !isPart(box.kind) : leastOf(box).high > 0) ? "number" : "content";
  }
  return home?.along !== way && cell.sits[way] === "fill" ? "fill" : "content";
}
/** The same for what lies on the board itself. */
function couldOnBoard({ box, least }: There, way: Way, by: By): boolean {
  const isShown = least?.page?.[way] !== undefined;
  // Only a screen always has a height, and only a part of a back end grows wider by itself.
  const grows = !isShown && (way === 0 ? isPart(box.kind) : box.kind !== "screen");
  return by === "number" || (by === "page" ? isShown : by === "content" && grows);
}
function couldBy(there: There, way: Way, by: By): boolean {
  const { cell, home } = there;
  if (cell.up < 0) {
    return couldOnBoard(there, way, by);
  }
  switch (by) {
    case "number":
      return true;
    case "page":
      return false;
    case "content":
      return hasContent(cell);
    case "rest":
      return home?.along === way && canTakeRest(home);
    default:
      // What stands at another box is as large as its content, or as that box.
      return home?.along !== way && !cell.stands && canFill(there, way);
  }
}
/** In a row, only a number says that a small one is as high as that. And one word means the middle both ways. */
const canFill = ({ cell, home }: There, way: Way): boolean =>
  cell.sits[other(way)] !== "middle" &&
  (home === undefined ||
    (!home.canGrow && (!isSmallCell(cell, home.along) || isPicture(cell.box.kind))));
/** Whether there is a rest of the room in there that somebody could take. */
export const canTakeRest = ({ cell, isEndless }: Home): boolean =>
  !isEndless && whyNoRest({ name: "" }, cell.box) === undefined;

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
