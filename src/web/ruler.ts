// How big words are, asked from the twin. The browser has laid them out already, so measuring them
// again would only be a second opinion.
import type { Part } from "#engine/given";
import type { Ruler } from "#engine/layout";
import { scrollerOf } from "#engine/page";
import type { Shapes } from "#engine/shape";
import type { Color, Full } from "#skin/skin";
import { inContext, RIGHT_TO_LEFT } from "#web/context";
import { hasCursor } from "#web/focus";
import type { Pictures, Spot } from "#web/pictures";
import type { Twin } from "#web/twin";
import { homeOf, playerOf } from "#web/words";

/** A piece of a line that is drawn on its own, and where it begins. */
export type Cut = readonly [says: string, x: number];
/** One line, as letters of the words. Its place counts from the left of the room that they have. */
export interface Line {
  readonly from: number;
  readonly to: number;
  readonly x: number;
  readonly wide: number;
  /** Only where a canvas would put the letters somewhere else than the page does. */
  readonly cuts?: readonly Cut[] | undefined;
  /** Where its middle is in the window. The letters of another font reach further up or down, but hardly move that. */
  readonly middle: number;
}
/** How the browser broke the words of a box. */
export interface Lines {
  readonly words: string;
  readonly lines: readonly Line[];
  /** A line ended because there was no more room, and not because the words say so. */
  readonly isBroken: boolean;
  readonly isRtl: boolean;
  /** Only where some of the words stand out. Whoever has read those draws them as well, piece by piece. A hand can be on a link in them. */
  readonly put?: (
    pictures: Pictures,
    how: { readonly look: Full; readonly ink: Color; readonly lit?: Element | undefined },
    spot: Spot,
    shapes: Shapes,
  ) => void;
}
const NONE: Lines = { words: "", lines: [], isBroken: false, isRtl: false };

/** What is known about the words of a box, and about which of them stand out. */
interface Known {
  readonly words: string;
  readonly html: string | undefined;
  /** How wide they are in one piece. */
  wide?: number;
  lines?: Lines;
  /** The room that they had when the browser broke them into these lines. */
  room?: number;
}
export interface WebRuler extends Ruler {
  /** The lines that `layOut` has asked about. */
  readonly linesOf: (part: Part, at: number) => Lines;
  /** Where the browser has a box of the page, for whoever compares the two. */
  readonly placeOf: (at: number) => readonly number[];
}
/** Does something while nothing on the page leans. */
type Flat = <T>(then: () => T) => T;
/**
 * It asks once and keeps the answer, until a box says something else or gets another width. What it asks about can stand on
 * something that leans right now. Then `flat` lays that down first.
 */
export function newRuler(twin: Twin, flat: Flat = (then) => then()): WebRuler {
  const all = new WeakMap<Part, Known[]>();
  let bar: number | undefined;
  let isRoundedUp: boolean | undefined;
  const knownOf = (part: Part, at: number): Known => {
    const list = all.get(part) ?? [];
    all.set(part, list);
    const [before, words = "", html] = [list[at], part.words[at], part.marks[at]?.html];
    const isSame = before?.words === words && before.html === html;
    return isSame ? before : (list[at] = { words, html });
  };
  /** Where some of the words stand out, whoever brings those along reads them, piece by piece. */
  const read = (part: Part, at: number): Lines => {
    const [element, marks] = [twin.elementAt(part, at), part.marks[at]];
    return marks
      ? playerOf(marks).read(marks, homeOf(element) as HTMLElement, twin.zoom, readText)
      : readLines(element, twin.zoom);
  };
  const linesOf = (part: Part, at: number): Lines =>
    (knownOf(part, at).lines ??= flat(() => read(part, at)));
  const wideOf = (part: Part, at: number): number => {
    const { lines, isBroken } = linesOf(part, at);
    // They are in several lines right now, because there isn't enough room.
    const whole = (): Lines =>
      inOnePiece(twin.elementAt(part, at), twin.zoom, () => read(part, at));
    const wide = widest(isBroken ? flat(whole).lines : lines);
    isRoundedUp ??= roundsUp(twin.root);
    return isRoundedUp ? Math.ceil(wide * 64 - 0.01) / 64 : wide;
  };
  return {
    linesOf,
    placeOf: (at) => flat(() => placeAt(twin, twin.part, at)),
    known: new WeakMap(),
    wide: (part, at) => (knownOf(part, at).wide ??= wideOf(part, at)),
    lines: (part, at, room) => {
      const known = knownOf(part, at);
      if (known.room !== undefined && known.room !== room) {
        known.lines = undefined;
      }
      known.room = room;
      return Math.max(1, linesOf(part, at).lines.length);
    },
    typed: (part, at) => twin.fields.linesAt(part, at),
    rows: (part, at) => {
      const list = twin.listAt(part, at);
      return list?.isLong ? list.count : (list?.rows ?? []);
    },
    bar: () => (bar ??= barOf(twin)),
    scrolled: (part, at) => twin.scrolledTo(part, at),
    stays: (part, at) => hasCursor(twin.root, twin.elementAt(part, at)),
  };
}
/**
 * Where the browser has a box: left, top, width and height, from the corner of its page or row. What is scrolled away
 * counts as if it weren't.
 */
export function placeAt(twin: Twin, part: Part, at: number): readonly number[] {
  const { zoom } = twin;
  const { list } = part;
  const from = twin.elementAt(part, 0).getBoundingClientRect();
  const rect = twin.elementAt(part, at).getBoundingClientRect();
  const place = [rect.left - from.left, rect.top - from.top, rect.width, rect.height];
  let [left = 0, top = 0, wide = 0, high = 0] = place.map((size) => size / zoom);
  const { place: first = 0 } = list.cells[at] ?? {};
  for (let one = scrollerOf(list, first); one; one = scrollerOf(list, one.place)) {
    const { scrollLeft, scrollTop } = twin.scrollerAt(part, one.at);
    [left, top] = [left + scrollLeft, top + scrollTop];
  }
  return [left, top, wide, high];
}
const widest = (lines: readonly Line[]): number =>
  lines.reduce((most, { wide }) => Math.max(most, wide), 0);

/**
 * Safari makes a box a bit wider than the words in it: up to the next 64th of a pixel. In a long row,
 * that adds up. The others measure words in such steps already.
 */
function roundsUp(root: HTMLElement): boolean {
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;font:15px sans-serif";
  root.append(probe);
  const isWider = ["i", "Wi", "a chat", "5:30"].some((words) => {
    probe.textContent = words;
    const node = probe.firstChild as Text;
    const [text] = rectsOf(node, 0, words.length);
    return probe.getBoundingClientRect().width - (text?.width ?? 0) > 0.0005;
  });
  probe.remove();
  return isWider;
}
/**
 * Lets go of the twin's width for a moment, so that only the words themselves say where lines end. The box keeps its
 * height. Or a list around it would get shorter meanwhile, and whoever is at the far end of that would be pushed.
 */
function inOnePiece(element: HTMLElement, zoom: number, read: () => Lines): Lines {
  const { style } = element;
  const { cssText: before } = style;
  const { height } = element.getBoundingClientRect();
  style.cssText = `${before};white-space:pre;min-height:${height / zoom}px`;
  const lines = read();
  style.cssText = before;
  return lines;
}
/** Not always a whole number, and `clientWidth` would round it. */
function barOf(twin: Twin): number {
  const [probe, inside] = [document.createElement("div"), document.createElement("div")];
  probe.style.cssText =
    "position:absolute;visibility:hidden;width:100px;height:9px;overflow:hidden auto;scrollbar-width:thin;scrollbar-gutter:stable";
  inside.style.height = "1px";
  probe.append(inside);
  twin.root.append(probe);
  const { width } = inside.getBoundingClientRect();
  probe.remove();
  return 100 - width / twin.zoom;
}

/** Only made with the first line, because a server loads this file too, and has no document. */
let range: Range | undefined;
function rectsOf(node: Text, from: number, to: number): DOMRectList {
  range ??= document.createRange();
  range.setStart(node, from);
  range.setEnd(node, to);
  return range.getClientRects();
}
interface Row extends Pick<Line, "middle"> {
  readonly top: number;
  left: number;
  right: number;
}
/** The lines in an element, or only some of them. */
export function readLines(outside: HTMLElement, zoom: number, some = ALL): Lines {
  const element = homeOf(outside) as HTMLElement;
  const node = element.firstChild;
  return node instanceof Text ? readText(node, element, zoom, some) : NONE;
}
/** The lines of a text. Their places count from the left of the room that all words in this element have. */
export function readText(node: Text, element: HTMLElement, zoom: number, some = ALL): Lines {
  const [first, last] = some;
  const words = node.data;
  const { direction, paddingLeft } = getComputedStyle(element);
  const left = element.getBoundingClientRect().left / zoom + Number.parseFloat(paddingLeft);
  // One more, because that one says where the last one ends.
  const rows = rowsIn(rectsOf(node, 0, words.length), zoom).slice(first, last + 1);
  const starts = startsOf(node, rows, zoom, first === 0);
  const isRtl = direction === "rtl";
  const isApart = APART.test(words);
  const lines = rows.slice(0, last - first).map((row, k): Line => {
    const from = starts[k] ?? 0;
    const next = starts[k + 1] ?? words.length;
    const to = endOf(words, from, next);
    const isOdd = hasInside(node, from, to, next);
    const where = isOdd ? APART_OR_NOT_A_WORD : isApart ? APART : undefined;
    const sayOf = (start: number, end: number): Cut => {
      const all = [...rectsOf(node, start, end)].filter(({ width }) => width > 0);
      const x = Math.min(...all.map((rect) => rect.left)) / zoom - row.left;
      return [inContext(words, start, end, isRtl), Number.isFinite(x) ? x : 0];
    };
    const cuts = where && cutsOf(words, from, to, where, sayOf);
    const { middle } = row;
    return { from, to, x: row.left - left, wide: row.right - row.left, cuts, middle };
  });
  const isBroken = starts.some((from, k) => k > 0 && words[from - 1] !== "\n");
  return { words, lines, isBroken, isRtl };
}
/** A browser gives a line in several pieces where the direction changes in it. */
function rowsIn(rects: DOMRectList, zoom: number): readonly Row[] {
  const rows: Row[] = [];
  for (const rect of rects) {
    const [top, left, right] = [rect.top / zoom, rect.left / zoom, rect.right / zoom];
    const last = rows.at(-1);
    if (!last || Math.abs(last.top - top) >= 3) {
      rows.push({ top, left, right, middle: (top + rect.bottom / zoom) / 2 });
    } else if (rect.width > 0) {
      last.left = Math.min(last.left, left);
      last.right = Math.max(last.right, right);
    }
  }
  return rows;
}
type Some = readonly [from: number, to: number];
const ALL: Some = [0, Number.POSITIVE_INFINITY];
/** With which letter each line begins. `isAtStart`: the first of them is the first one of all. */
function startsOf(
  node: Text,
  rows: readonly Row[],
  zoom: number,
  isAtStart: boolean,
): readonly number[] {
  const starts = isAtStart ? [0] : [];
  for (const { top } of rows.slice(starts.length)) {
    let low = (starts.at(-1) ?? -1) + 1;
    let high = node.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (topAt(node, middle) / zoom > top - 2) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    starts.push(low);
  }
  return starts;
}
/** A letter can have an empty place on the line before as well, and none at all where a line ends. */
function topAt(node: Text, at: number): number {
  for (let k = at; k >= 0; k--) {
    const rects = [...rectsOf(node, k, k + 1)];
    const place = rects.find(({ width }) => width > 0) ?? rects[0];
    if (place) {
      return place.top;
    }
  }
  return Number.NEGATIVE_INFINITY;
}
/**
 * Whether the room at the end of a line stands in the middle of what one sees. In Firefox, it stays with the last word, and
 * when that is read from the right, there are others behind it. No canvas does that.
 */
function hasInside(node: Text, from: number, end: number, next: number): boolean {
  const words = node.data;
  if (end === next || words[next - 1] === "\n" || !RIGHT_TO_LEFT.test(words.slice(from, end))) {
    return false;
  }
  const [last] = rectsOf(node, end - 1, end);
  const [room] = rectsOf(node, end, next);
  return room !== undefined && last !== undefined && room.width > 0 && room.left < last.left;
}
/** Without the room at its end, which no browser draws. */
function endOf(words: string, from: number, next: number): number {
  let end = next;
  while (end > from && (words[end - 1] === " " || words[end - 1] === "\n")) {
    end--;
  }
  return end;
}

/**
 * A canvas doesn't move two kana closer together, and a page does. And a tab is as wide as a space there. So for each of
 * these letters we ask where it is.
 */
const APART = /[\t\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/;
const APART_OR_NOT_A_WORD = /[\s\p{P}\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
/** Each of these letters by itself, and what stands between them. */
function cutsOf(
  words: string,
  from: number,
  to: number,
  where: RegExp,
  sayOf: (start: number, end: number) => Cut,
): readonly Cut[] {
  const cuts: Cut[] = [];
  let open = from;
  for (let at = from; at < to; at++) {
    if (!where.test(words[at] ?? "")) {
      continue;
    }
    if (open < at) {
      cuts.push(sayOf(open, at));
    }
    cuts.push(sayOf(at, at + 1));
    open = at + 1;
  }
  if (open < to) {
    cuts.push(sayOf(open, to));
  }
  return cuts;
}
