// Reads a drawing that somebody pastes on a board. Its addresses mean boxes in the text, and a drawing for this board
// can also name some that are there already.
import { entryAt, seek } from "#bones/address";
import { inOrder, type Lost, type Seek } from "#bones/resolve";
import { readRows, rowsIn, sayLost, type WrongLine } from "#bones/text";
import { type Box, entriesOf, type Entry, type Facts, type Tree } from "#bones/tree";

export interface Read {
  /** Its boxes as they are written. */
  readonly raw: readonly Box[];
  /** The same with whole addresses. Before that of a box on the board stands a /, as before no name. */
  readonly tree: Tree;
  /** What boxes say about their place, by their address. Only where they go, one knows whether that can be. */
  readonly loose: ReadonlyMap<string, Facts>;
  readonly wrong: readonly WrongLine[];
  /**
   * An arrow has two addresses for one box. Nobody means that, but a link and the page that it leads to often have one
   * name. Whoever writes the same address twice means an arrow from a box to itself.
   */
  readonly isTwisted: boolean;
}

/** A drawing that is whole in itself means only its own boxes. One for this board also means others. */
export function readFor(tree: Tree, text: string): Read {
  const own = readWith(text, seek);
  return own.wrong.length === 0 && !own.isTwisted ? own : readWith(text, lookOn(tree));
}
function readWith(text: string, look: Seek): Read {
  const wrong: WrongLine[] = [];
  const loose = new Map<string, Facts>();
  const { boxes, arrows, lineOf } = readRows(rowsIn(text), (line, what) => {
    wrong.push({ line, what });
  });
  const written = { boxes, arrows };
  const fail = (lost: Lost): void => {
    const facts = looseIn(lost, (address) => look(written, address));
    if (facts) {
      const before = loose.get(lost.box) ?? {};
      const near = [...(before.near ?? []), ...(facts.near ?? [])];
      loose.set(lost.box, { ...before, ...facts, ...(near.length > 0 && { near }) });
    } else {
      wrong.push({ line: lineOf(lost.of), what: sayLost(lost) });
    }
  };
  const tree = inOrder(written, fail, look, true);
  const at = (address: string): string => {
    const found = look(tree, address);
    return typeof found === "string" ? address : found.path;
  };
  const isTwisted = arrows.some(({ from, to }) => from !== to && at(from) === at(to));
  return { raw: boxes, tree, loose, wrong, isTwisted };
}
/**
 * What can't be only because nobody knows yet where a box goes: the state in which a box at the top is there, what it lies over
 * or stands beside, and the field that it's for. The same for a box in it, when that's one on the board.
 */
function looseIn(
  { box, gone }: Lost,
  look: (address: string) => Entry | string,
): Facts | undefined {
  const { over, near, onlyIn, for: field } = (gone ?? {}) as Facts;
  const to = over ?? near?.[0]?.to ?? field;
  const isTop = !box.includes(".");
  if (to === undefined) {
    return isTop && onlyIn !== undefined ? { onlyIn } : undefined;
  }
  const found = look(to);
  const isFromBoard = typeof found === "object" && found.path.startsWith("/");
  const facts = { ...(over !== undefined && { over }), ...(near && { near }) };
  return isTop || isFromBoard
    ? { ...facts, ...(field !== undefined && { for: field }) }
    : undefined;
}
/** Finds a box in the text, or else on the board. There, a whole address says more than a short one in the text. */
export function lookOn(tree: Tree): Seek {
  return (own, address) => {
    const here = seek(own, address);
    if (entryAt(own, address) || (typeof here === "object" && !entryAt(tree, address))) {
      return here;
    }
    const there = onBoard(tree, address);
    // Of two boxes in the text one has to hear, whatever is on the board.
    return typeof here === "string" && here.includes(" fits ") ? here : there;
  };
}
function onBoard(tree: Tree, address: string): Entry | string {
  const path = address.startsWith("/") ? address.slice(1) : undefined;
  const found =
    path === undefined
      ? seek(tree, address)
      : (entryAt(tree, path) ?? `no box is called "${path}"`);
  // Nobody asks what that one points to itself.
  return typeof found === "string"
    ? found
    : { box: { name: found.box.name }, path: `/${found.path}` };
}

/** Kinds and sizes: what only a drawing says, and hardly any sentence. */
const saysMuch = ({ kind, wide, high, thick }: Box): boolean =>
  (kind ?? wide ?? high ?? thick) !== undefined;
/** How a row of a list begins. */
export const LISTED = /^(?:[-*•–]|\d+[.)]) /;
/**
 * Whether it is one at all. A plain sentence is a box with a name, too, and a list a box with others in it. So
 * something has to be there that only a drawing has. With a mistake in it, it still is one when most of it is right,
 * or when it stands between marks.
 */
export function isDrawing({ raw, tree, wrong }: Read, isMarked: boolean): boolean {
  const all = raw.flatMap((box) => entriesOf(box).map((entry) => entry.box));
  const much = all.filter(saysMuch).length;
  if (wrong.length > 0) {
    return much > 0 && (isMarked || much >= wrong.length);
  }
  const isOutline = all.some(({ inside }) => inside) && !all.some(({ name }) => LISTED.test(name));
  const isArrow = all.length === 0 && tree.arrows.length > 0;
  return much > 0 || isOutline || isArrow || all.some(({ same }) => same !== undefined);
}

/** So many letters of a line are enough to find it. */
const FEW = 48;
/** Which line is wrong, and why. Somebody has the text before them, and nothing of it is on the board. */
export function sayWrong(text: string, wrong: readonly WrongLine[]): string {
  const [{ line, what } = { line: 1, what: "" }] = [...wrong].sort((a, b) => a.line - b.line);
  const said = text.split("\n")[line - 1]?.trim() ?? "";
  const short = said.length > FEW ? `${said.slice(0, FEW - 1).trimEnd()}…` : said;
  // Elsewhere, only a part of a line is left out. Here that's everything.
  const why = what.replace(", so it's left out", "").replace("` is left out: ", "`: ");
  return `Nothing is drawn, because of line ${line}, \`${short}\`: ${why}`;
}
