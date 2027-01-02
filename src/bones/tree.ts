// The tree: one drawing as plain data. Layout, painter, board and running code read nothing
// else. Every notation is written from it and read back into it.
import { onPage } from "#bones/on-page";
import type { Takes } from "#bones/takes";

export { type Picks, picksOf } from "#bones/takes";

/** The parts of a back end. */
export const BACK_END = ["service", "database", "files", "queue", "job", "external"] as const;
/** What a box can be: a screen, something on a screen, or a part of a back end. */
export const KINDS = [
  "screen",
  "title",
  "text",
  "picture",
  "button",
  "link",
  "field",
  "choice",
  "toggle",
  "tick",
  "slider",
  "model",
  ...BACK_END,
] as const;
export type Kind = (typeof KINDS)[number];
export const isPart = (kind: Kind | undefined): boolean => BACK_END.some((one) => one === kind);
/**
 * What looks like a field: one types into it, or chooses one out of a list there. Its words only stand there as long as nothing
 * else does.
 */
export const looksLikeField = (kind: Kind | undefined): boolean =>
  kind === "field" || kind === "choice";
/** A switch, or one that looks like a tick. */
export const isSwitch = (kind: Kind | undefined): boolean => kind === "toggle" || kind === "tick";
/** What has an element of the browser in its box, in which somebody types something, chooses it, or pulls a knob. */
export const isInput = (kind: Kind | undefined): boolean =>
  looksLikeField(kind) || kind === "slider";
/**
 * What somebody fills in, because they type into it, choose something there, turn it or pull its knob. A text can be for that, and
 * something can be wrong with it.
 */
export const isFilled = (kind: Kind | undefined): boolean => isInput(kind) || isSwitch(kind);
/** What somebody can use. */
export const isUsed = (kind: Kind | undefined): boolean =>
  kind === "button" || kind === "link" || isFilled(kind);
/** What shows words of its own, and not its name. On a slider, one only sees a knob on a line. So a text or its name says what it's for. */
export const speaks = (kind: Kind | undefined): boolean =>
  (isUsed(kind) && kind !== "slider") || kind === "title" || kind === "text";
/** Whether it's as large as what one sees of it: as its words, or as a knob on a line. A plain box or a picture is as large as somebody says. */
export const hasOwnSize = (kind: Kind | undefined): boolean => speaks(kind) || kind === "slider";

/** `middle` alone names both directions. Every other place says one or both by name. */
export const PLACES = [
  "middle",
  "left",
  "right",
  "top",
  "bottom",
  "top left",
  "top middle",
  "top right",
  "left middle",
  "right middle",
  "bottom left",
  "bottom middle",
  "bottom right",
] as const;
export type Place = (typeof PLACES)[number];

export const SIDES = ["behind", "in front of", "right of", "left of", "above", "below"] as const;
export type Side = (typeof SIDES)[number];

/** A place that another box gives, in depth too. */
export interface Near {
  readonly side: Side;
  readonly to: string;
  /** How far away. Without it, right beside the other one. */
  readonly by?: number;
}

/** How many lines a box has. On a field: always so many, or one at first and up to so many while somebody writes. Elsewhere: at most so many, ending in "…". */
export type Lines = number | { readonly upTo: number };
/** How many it has at most. */
export const mostOf = (lines: Lines): number => (typeof lines === "number" ? lines : lines.upTo);
/** On a field, fixed and growing lines stay distinct. Elsewhere, both mean at most: `1` for one line, `{ upTo: N }` for more. */
export function normalizedLines(kind: Kind | undefined, lines: Lines): Lines {
  if (kind === "field") {
    return lines;
  }
  const most = mostOf(lines);
  return most === 1 ? 1 : typeof lines === "object" ? lines : { upTo: most };
}
/** As a drawing says it: "6 lines", "up to 5 lines". */
export const sayLines = (lines: Lines): string =>
  `${typeof lines === "number" ? "" : "up to "}${mostOf(lines)} ${mostOf(lines) === 1 ? "line" : "lines"}`;

/** What is known about a box. A fact that isn't known is no field at all. */
export interface Facts {
  /** Without one it's a plain box. */
  readonly kind?: Kind;
  /** What the screen says. Without them, code gives the words. */
  readonly words?: string;
  /** The other example options of a choice, after the first one in `words`. */
  readonly moreWords?: readonly string[];
  /**
   * Those words are only an example, such as a name in a list. One sees them where somebody draws. In a page that runs
   * nobody does, because code gives the real ones.
   */
  readonly example?: true;
  /**
   * The address of the field, the choice, the slider or the switch that this text is for. Before that, it's its label. After it,
   * it's a hint, or what is wrong with it.
   */
  readonly for?: string;
  /** What somebody types into this field, such as an email address. A phone shows the keys for it, and a browser can fill it in. */
  readonly takes?: Takes;
  /** What is inside goes from left to right. Without it, from top to bottom. On a choice, its options lie open side by side. */
  readonly row?: true;
  /** In a row: whatever doesn't fit beside the others begins the next line. */
  readonly wraps?: true;
  /** On a choice: all options lie open on the page, below each other. */
  readonly column?: true;
  /** On a choice: all options lie open on the page, and one can choose any number of them. */
  readonly several?: true;
  /** All rows in it line up, column by column. The first one that isn't one of many is its head. */
  readonly table?: true;
  readonly wide?: number;
  readonly high?: number;
  /** On a field: how high it is for whoever writes in it. On a title, a text, a button or a link: at most so many lines, ending in "…". */
  readonly lines?: Lines;
  /** A solid slab. */
  readonly thick?: number;
  /** It takes all the room the others leave. */
  readonly rest?: true;
  /** One is drawn, any number can be there. */
  readonly many?: true;
  /** It can hold more than fits, and opens at its first entry. Or at its last one, such as the newest message of a chat. */
  readonly scrolls?: true | "from the end";
  /** A switch that is on. Or the button or the link that somebody has chosen, such as the tab one is on. */
  readonly on?: true;
  /** It's there, but nobody can use it: a button, a link, a field, a choice, a slider or a switch. */
  readonly disabled?: true;
  /** The address of the box it lies on. It takes no room there. */
  readonly over?: string;
  readonly at?: Place;
  readonly near?: readonly Near[];
  /** In degrees. Above zero its front looks to your left. */
  readonly turned?: number;
  /** Where one sees it, code says that draws on the same page, such as a name in a chart. */
  readonly placed?: true;
  /** The address of the part it repeats. */
  readonly same?: string;
  /** How one always sees that part here, such as "signed out": in this state, or in all of these. */
  readonly as?: string | readonly string[];
  /**
   * It's there only in this state of the box around it, or when all of these hold. In a text that is for a field, "wrong" is the
   * state of that one.
   */
  readonly onlyIn?: string | readonly string[];
}

/** Whether a choice lies open on the page, instead of opening a list on a press. */
export const isOpenChoice = (
  box: Pick<Facts, "kind" | "takes" | "row" | "column" | "several">,
): boolean => box.kind === "choice" && !box.takes && Boolean(box.row || box.column || box.several);
/** Whether somebody types into a choice to search its options. */
export const isSearchChoice = (box: Pick<Facts, "kind" | "takes">): boolean =>
  box.kind === "choice" && box.takes === "search";
/** All words that a box has in the drawing: one for most boxes, or the example options of a choice. */
export const examplesOf = ({
  words,
  moreWords = [],
}: Pick<Facts, "words" | "moreWords">): readonly string[] =>
  words === undefined ? moreWords : [words, ...moreWords];

/** All states that a box says. Several are the same list as in the box. */
export const saidStates = ({
  onlyIn = [],
}: {
  readonly onlyIn?: Facts["onlyIn"] | undefined;
}): readonly string[] => (typeof onlyIn === "string" ? [onlyIn] : onlyIn);
/** The states in which a box always shows the part that it repeats. Several are the same list as in the box. */
export const asOf = ({ as = [] }: { readonly as?: Facts["as"] | undefined }): readonly string[] =>
  typeof as === "string" ? [as] : as;
/** The state of a field in which something is wrong with what stands there. */
export const WRONG = "wrong";
/** Whether this text says what is wrong with the field that it's for. It's only there as long as something is. */
export const isMistake = (box: Pick<Facts, "for" | "onlyIn">): boolean =>
  box.for !== undefined && saidStates(box).includes(WRONG);
/** The states of the box around it that have to hold for this box to be there. */
export const statesOf = (box: Pick<Facts, "for" | "onlyIn">): readonly string[] =>
  isMistake(box) ? saidStates(box).filter((one) => one !== WRONG) : saidStates(box);
/** As `onlyIn` and `as` keep them: one state as its name, several as a list. */
export function packedStates(all: readonly string[]): Facts["onlyIn"] {
  const states = [...new Set(all)];
  return states.length <= 1 ? states[0] : states.length === all.length ? all : states;
}
/** All states that these boxes know, in the order in which they are written. */
export const statesIn = (all: readonly Facts[]): readonly string[] => [
  ...new Set(all.flatMap(statesOf)),
];
/** What it takes to see each of these boxes: "loading" for one, and "loading" together with "slow" for another one. */
export function statesTogether(all: readonly Facts[]): readonly (readonly string[])[] {
  const known = statesIn(all);
  const sets = all.map((one) => known.filter((state) => statesOf(one).includes(state)));
  return sets.filter(
    (set, k) => set.length > 0 && sets.findIndex((other) => isSame(other, set)) === k,
  );
}
/**
 * All states that hold while a box is in this one. Where nothing in it needs this one alone, that's one more: "slow" only says
 * something as long as it's "loading". `all` is what is in the box.
 */
export const statesWith = (all: readonly Facts[], is: string): readonly string[] =>
  statesTogether(all)
    .filter((set) => set.includes(is))
    .reduce<readonly string[] | undefined>(
      (least, set) => (least && least.length <= set.length ? least : set),
      undefined,
    ) ?? [is];

export interface Box extends Facts {
  readonly name: string;
  readonly inside?: readonly Box[];
}

/** One way in which a box points to another one: it lies over it, stands beside it, repeats it, or is a text for it. */
export interface Point {
  readonly as: "over" | "near" | "same" | "for";
  readonly to: string;
  readonly near?: Near;
}
export const pointsOf = ({ over, near = [], same, for: field }: Box): readonly Point[] => [
  ...(over === undefined ? [] : [{ as: "over", to: over } as const]),
  ...near.map((one) => ({ as: "near", to: one.to, near: one }) as const),
  ...(same === undefined ? [] : [{ as: "same", to: same } as const]),
  ...(field === undefined ? [] : [{ as: "for", to: field } as const]),
];

export interface Arrow {
  readonly from: string;
  readonly to: string;
  /** Free words in one line. */
  readonly does: string;
}

/**
 * A whole drawing. Its addresses are always whole, and it never changes: a change makes a new
 * tree, in which every box that stayed the same is the same object.
 */
export interface Tree {
  readonly boxes: readonly Box[];
  readonly arrows: readonly Arrow[];
}

/**
 * Whether a box at the top is a part that any page can show: it's neither a page itself, nor something of a back end, and it
 * shows no other one.
 */
export const isForPages = ({ kind, same }: Box): boolean =>
  same === undefined && kind !== "screen" && !isPart(kind);

/** A box and where it is. */
export interface Entry {
  readonly box: Box;
  /** Its whole address: the names from the outside in, with dots between them. */
  readonly path: string;
  /** The box it's inside of. A box at the top has none. */
  readonly parent?: Entry;
}

/** The page that a box stands on, or that it is. */
export function topOf(entry: Entry): Entry {
  let top = entry;
  while (top.parent) {
    top = top.parent;
  }
  return top;
}

/**
 * A box at the top and everything in it, each box before what is inside it. Worked out once,
 * so after a change only the page it was made on costs anything again.
 */
export const entriesOf = (top: Box): readonly Entry[] => onPage(top).all();

/** Every box in the order it's written. So its number is its place in this list. */
export const entries = (tree: Tree): readonly Entry[] =>
  tree.boxes.flatMap((top) => entriesOf(top));

/** Whether two drawings say the same. The order of the arrows says nothing. */
export function equal(a: Tree, b: Tree): boolean {
  const sorted = ({ arrows }: Tree): readonly string[] =>
    arrows.map(({ from, to, does }) => JSON.stringify([from, to, does])).sort();
  return isSame(a.boxes, b.boxes) && isSame(sorted(a), sorted(b));
}
/** Compares plain data. Two trees share whatever no change has touched, so this is quick. */
export function isSame(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((one, k) => isSame(one, b[k]));
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) {
    return false;
  }
  const [one, two] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return keys.every((key) => Object.hasOwn(two, key) && isSame(one[key], two[key]));
}
