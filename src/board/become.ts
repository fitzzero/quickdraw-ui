// What a box is, and what goes along when it becomes something else. That takes one press. So whatever follows
// from it happens by itself: what the box says, how high it is, and a name that nobody has chosen.
import { type Change, pick } from "#bones/act";
import { entryAt } from "#bones/address";
import { type Changed, withFacts } from "#bones/anew";
import { isSmall, sitsAt } from "#bones/place";
import { canBeOff, canBeOn } from "#bones/resolve";
import {
  BACK_END,
  type Box,
  entries,
  entriesOf,
  hasOwnSize,
  isForPages,
  isPart,
  type Kind,
  speaks,
  type Tree,
} from "#bones/tree";
import { freeName } from "#board/fit";
import { isGiven, wordFor } from "#board/labels";
import { placeFor } from "#board/size";
import { DESK, PHONE } from "#board/view";

/** Something that a box could be. */
export interface Could {
  /** Without one, it's a plain box. */
  readonly kind: Kind | undefined;
  /** The word that people read for it. */
  readonly says: string;
  /** That's what it is now. */
  readonly isOn: boolean;
  /** This box can't be that. */
  readonly isOff: boolean;
}
const ON_SCREEN: readonly Kind[] = [
  ...(["title", "text", "button", "field", "choice", "toggle", "tick", "slider"] as const),
  ...(["link", "picture"] as const),
];

/** What a box could be where it is: something on a screen, a part of a back end, or a page. */
export function couldBe(tree: Tree, path: string): readonly Could[] {
  const [top = path] = path.split(".", 1);
  const [box, page] = [path, top].map((one) => entryAt(tree, one)?.box);
  if (!box || !page) {
    return [];
  }
  const isOnPages = page.kind === "screen" ? box !== page : isShown(tree, page);
  const others = [...(box === page ? (["screen"] as const) : []), undefined, ...BACK_END];
  const kinds: readonly (Kind | undefined)[] = isOnPages ? [undefined, ...ON_SCREEN] : others;
  return kinds.map((kind) => {
    const isOn = kind === box.kind;
    return { kind, says: wordFor(kind), isOn, isOff: !isOn && !canBe(box, kind) };
  });
}
/** Whether a box on the board itself is a part that pages show, or is about to be one: something of a page is in it. */
const isShown = (tree: Tree, part: Box): boolean =>
  isForPages(part) &&
  (entries(tree).some(({ box }) => box.same === part.name) ||
    entriesOf(part).some(({ box: { kind } }) => ON_SCREEN.some((one) => one === kind)));
/** With others in it, a box can't say anything itself. And in a slider, nothing can stand. */
const canBe = ({ inside }: Box, kind: Kind | undefined): boolean =>
  inside === undefined || !hasOwnSize(kind);

/** The changes, or none when it's that already, or can't be. Without a kind, it's a plain box again. */
export function become(tree: Tree, path: string, kind: Kind | undefined): readonly Change[] {
  const { box, parent } = entryAt(tree, path) ?? {};
  if (!box || box.kind === kind || !canBe(box, kind) || (kind === "screen" && parent)) {
    return [];
  }
  const said = {
    words: speaks(kind) ? wordsOf(box) : undefined,
    ...roomOf(box, kind, parent?.box),
  };
  const after = withFacts(box, { ...said, kind });
  const news = ["kind", ...Object.keys(said)].filter(
    (fact) => box[fact as keyof Box] !== after[fact as keyof Box],
  );
  // The board calls a screen a page. All others are called by what they are.
  const word = kind === "screen" ? "Page" : wordFor(kind);
  const others = (parent?.box.inside ?? tree.boxes).filter((one) => one !== box);
  const name = isGiven(box) ? freeName(word, others) : box.name;
  return [
    { do: "set", box: path, ...pick(after, news) },
    ...(name === box.name ? [] : [{ do: "rename", box: path, name } as const]),
  ];
}
/** What becomes of its size and its place. */
const roomOf = (box: Box, kind: Kind | undefined, home: Box | undefined): Changed =>
  hasOwnSize(kind)
    ? asHighAsItself(box, home)
    : home
      ? staysInRow(box, kind, home)
      : sizeOfPage(box, kind);
/** How something is that somebody can use: on, or disabled. Each of them is there or not. */
export type State = "on" | "disabled";
export interface CouldBe {
  readonly state: State;
  /** The word that people read for it. */
  readonly says: string;
  readonly isOn: boolean;
}
export function statesOf({ on, disabled, ...box }: Box): readonly CouldBe[] {
  return [
    ...(canBeOn(box) ? [{ state: "on", says: "On", isOn: on === true } as const] : []),
    ...(canBeOff(box)
      ? [{ state: "disabled", says: "Disabled", isOn: disabled === true } as const]
      : []),
  ];
}
/** The other way round than it is now. */
export function turn(box: Box, path: string, state: State): Change {
  const is = box[state] === true;
  return {
    do: "set",
    box: path,
    ...(is ? { facts: {}, not: [state] } : { facts: { [state]: true } }),
  };
}

/** What it says goes on. A box that somebody has named says its name, and any other one nothing yet. */
const wordsOf = (box: Box): string | undefined =>
  box.words?.trim() ? box.words : isGiven(box) ? undefined : box.name;

/** What is in the way when a box is only as high as its words, or as a knob. */
function asHighAsItself({ at, high, over, kind }: Box, home: Box | undefined): Changed {
  const plain = { high: undefined, row: undefined, scrolls: undefined };
  if (!home?.row && over === undefined) {
    // In a column, the rest is a height.
    return { ...plain, rest: undefined };
  }
  // In a row, or on top of a page, it would fill all of that without a height. Only a place says that it doesn't.
  // Only what stood in the middle without a word does so again.
  const isAtTop =
    high !== undefined && !isSmall({ kind, over, high }, false) && sitsAt(at, 1) === "fill";
  return isAtTop ? { ...plain, at: placeFor(sitsAt(at, 0), "start") } : plain;
}

/** With a size, a small one in a row stands in the middle, and a plain box at the top. A place keeps it where it was. */
function staysInRow({ at, ...box }: Box, kind: Kind | undefined, home: Box): Changed {
  const { high, rest, inside } = box;
  const [was, is] = [box, { ...box, kind }].map((one) => isSmall(one, inside !== undefined));
  if (!home.row || high === undefined || was === is || sitsAt(at, 1) !== "fill") {
    return {};
  }
  // What takes the rest can't say that it's in the middle.
  return is || !rest ? { at: placeFor(sitsAt(at, 0), is ? "start" : "middle") } : {};
}

/** A page that is wider than this was drawn for a desk. */
const WIDE = 640;
/**
 * Only a screen has the size of a phone or a desk. A part of a back end is as high as what is in it, and stays
 * wide when it was. That's how one knows which size it had, once it's a screen again.
 */
function sizeOfPage({ kind: was, wide = PHONE[0], high }: Box, kind: Kind | undefined): Changed {
  if (kind === "screen" && high === undefined) {
    const [across, down] = wide > WIDE ? DESK : PHONE;
    return { wide: across, high: down };
  }
  return isPart(kind) && !isPart(was)
    ? { high: undefined, ...(wide === PHONE[0] && { wide: undefined }) }
    : {};
}
