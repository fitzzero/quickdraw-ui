// How big words are, asked from the twin. The browser has laid them out already, so measuring them
// again would only be a second opinion.
import type { Part } from "#engine/given";
import type { Ruler } from "#engine/layout";
import { scrollerOf, showsWords } from "#engine/page";
import type { Sign } from "#twin/table";
import { barOf } from "#web/bar";
import { inContext, RIGHT_TO_LEFT } from "#web/context";
import { hasCursor } from "#web/focus";
import type { PutWords } from "#web/pictures";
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
  /** Clamped words ran out of room here and end with "…". */
  readonly hasEllipsis?: boolean | undefined;
  /** Clamped RTL text was cut mid-word while keeping the preceding letter's joined form. */
  readonly joins?: boolean | undefined;
}
/** How the browser broke the words of a box. */
export interface Lines {
  readonly words: string;
  readonly lines: readonly Line[];
  /** A line ended because there was no more room, and not because the words say so. */
  readonly isBroken: boolean;
  /** Clamped words were cut off at the line cap. */
  readonly isClipped?: boolean | undefined;
  readonly isRtl: boolean;
  /** What stands behind the last of them. */
  readonly sign?: Sign;
  /** Only where some of the words stand out. Whoever has read those draws them as well, piece by piece. */
  readonly put?: PutWords;
}
const NONE: Lines = { words: "", lines: [], isBroken: false, isRtl: false };

/** What is known about the words of a box, and about which of them stand out. */
interface Known {
  readonly words: string;
  readonly html: string | undefined;
  /** How wide they are in one piece. */
  wide?: number;
  /** How wide the longest one of them is. */
  word?: number;
  lines?: Lines;
  /** The room that they had when the browser broke them into these lines. */
  room?: number;
  /** In which layout `lines` was read before `room` was known. */
  seen?: number;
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
  let isRoundedUp: boolean | undefined;
  let turn = 0;
  const knownOf = (part: Part, at: number): Known => {
    const list = all.get(part) ?? [];
    all.set(part, list);
    const [before, words = "", html] = [list[at], part.words[at], part.marks[at]?.html];
    const isSame = before?.words === words && before.html === html;
    return isSame ? before : (list[at] = { words, html });
  };
  /** Where some of the words stand out, whoever brings those along reads them, piece by piece. */
  const read = (part: Part, at: number, unclamped = false): Lines => {
    const [element, marks] = [twin.elementAt(part, at), part.marks[at]];
    const clamp = unclamped ? undefined : part.list.cells[at]?.clamp;
    return marks
      ? playerOf(marks).read(
          marks,
          homeOf(element) as HTMLElement,
          twin.zoom,
          readText,
          clamp === undefined
            ? undefined
            : { lines: clamp, ellipsis: ellipsisWidth, stops: graphemeStops },
        )
      : readLines(element, twin.zoom, ALL, clamp);
  };
  const readIn = (part: Part, at: number, known: Known): Lines => {
    if (known.room === undefined && known.seen !== turn) {
      known.lines = undefined;
    }
    return (known.lines ??= ((known.seen = turn), read(part, at)));
  };
  const linesOf = (part: Part, at: number): Lines => {
    const known = knownOf(part, at);
    return known.lines && (known.room !== undefined || known.seen === turn)
      ? known.lines
      : flat(() => readIn(part, at, known));
  };
  const round = (wide: number): number => {
    isRoundedUp ??= roundsUp(twin.root);
    return isRoundedUp ? Math.ceil(wide * 64 - 0.01) / 64 : wide;
  };
  const wideOf = (part: Part, at: number): number => {
    const known = knownOf(part, at);
    const { lines, isBroken } = linesOf(part, at);
    if (!isBroken) {
      return round(widest(lines));
    }
    flat(() => wideAll(twin, part, at, knownOf, read, readIn, round));
    return known.wide ?? 0;
  };
  return {
    linesOf: (part, at) => {
      const [own, sign] = [linesOf(part, at), twin.fields.tables?.signAt(part, at)];
      return sign ? { ...own, sign } : own;
    },
    placeOf: (at) => flat(() => placeAt(twin, twin.part, at)),
    known: new WeakMap(),
    wide: (part, at) => (knownOf(part, at).wide ??= wideOf(part, at)),
    // Only a table asks for that.
    word: (part, at) => (knownOf(part, at).word ??= twin.fields.tables?.wordAt(part, at) ?? 0),
    lines: (part, at, room) => {
      const known = knownOf(part, at);
      if (known.room !== undefined && known.room !== room) {
        known.lines = undefined;
      }
      const count = linesOf(part, at).lines.length;
      known.room = room;
      return Math.max(1, count);
    },
    typed: (part, at) => twin.fields.linesAt(part, at),
    rows: (part, at) => {
      const list = twin.listAt(part, at);
      return list?.isLong ? list.count : (list?.rows ?? []);
    },
    bar: () => {
      turn++;
      return barOf(twin);
    },
    columns: (part, at) => twin.fields.tables?.measured(part, at),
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
/** One box whose words wrap right now, with what it needs to be asked in one piece and put back. */
type Broken = readonly [
  part: Part,
  at: number,
  known: Known,
  element: HTMLElement,
  before: string,
  home: HTMLElement,
  homeBefore: string,
  height: number,
];
/**
 * Asks for every broken text on the page and in its lists in one go: write into all, ask all, write back all.
 * That's two browser layouts for the whole list, however many rows it has.
 */
function wideAll(
  twin: Twin,
  first: Part,
  firstAt: number,
  knownOf: (part: Part, at: number) => Known,
  read: (part: Part, at: number, unclamped?: boolean) => Lines,
  readIn: (part: Part, at: number, known: Known) => Lines,
  round: (wide: number) => number,
): void {
  const plain: [Known, number][] = [];
  const broken: Broken[] = [];
  let isSeen = false;
  const look = (part: Part, at: number): void => {
    isSeen ||= part === first && at === firstAt;
    const known = knownOf(part, at);
    if (known.wide !== undefined) {
      return;
    }
    const { lines, isBroken } = readIn(part, at, known);
    if (isBroken) {
      const element = twin.elementAt(part, at);
      const home = homeOf(element) as HTMLElement;
      broken.push([
        part,
        at,
        known,
        element,
        element.style.cssText,
        home,
        home.style.cssText,
        element.getBoundingClientRect().height,
      ]);
    } else {
      plain.push([known, widest(lines)]);
    }
  };
  walkTexts(twin, twin.part, look);
  if (!isSeen) {
    look(first, firstAt);
  }
  const widths = inOnePiece(broken, twin.zoom, read);
  for (const [known, wide] of plain) {
    known.wide = round(wide);
  }
  for (const [k, [, , known]] of broken.entries()) {
    known.wide = round(widths[k] ?? 0);
  }
}
/**
 * Lets go of the twin's width for all of these at once, so that only the words themselves say where lines end. Each box
 * keeps its height meanwhile. Or a list around it would get shorter, and whoever is at the far end of that would be pushed.
 */
function inOnePiece(
  all: readonly Broken[],
  zoom: number,
  read: (part: Part, at: number, unclamped?: boolean) => Lines,
): readonly number[] {
  for (const [, , , element, before, home, homeBefore, height] of all) {
    element.style.cssText = `${before};white-space:pre;min-height:${height / zoom}px`;
    if (home !== element) {
      home.style.cssText = `${homeBefore};white-space:pre;display:block;overflow:visible;-webkit-line-clamp:unset;flex:none;width:max-content`;
    }
  }
  const widths = all.map(([part, at]) => widest(read(part, at, true).lines));
  for (const [, , , element, before, home, homeBefore] of all) {
    if (home !== element) {
      home.style.cssText = homeBefore;
    }
    element.style.cssText = before;
  }
  return widths;
}
/** Visits every box on the page and in its rows that shows words right now. */
function walkTexts(twin: Twin, part: Part, visit: (part: Part, at: number) => void): void {
  for (const cell of part.list.cells) {
    const { at } = cell;
    if (!part.isThere[at]) {
      continue;
    }
    if (cell.rows) {
      for (const row of twin.rowsAt(part, at)) {
        walkTexts(twin, row, visit);
      }
    } else if (showsWords(cell) && part.words[at] !== "" && (cell.size[0] < 0 || cell.box.rest)) {
      visit(part, at);
    }
  }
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
export function readLines(
  outside: HTMLElement,
  zoom: number,
  some = ALL,
  clamp?: number,
): Lines {
  const element = homeOf(outside) as HTMLElement;
  const node = element.firstChild;
  return node instanceof Text ? readText(node, element, zoom, some, clamp) : NONE;
}
/** The lines of a text. Their places count from the left of the room that all words in this element have. */
export function readText(
  node: Text,
  element: HTMLElement,
  zoom: number,
  some = ALL,
  clamp?: number,
): Lines {
  const [first, last] = some;
  const words = node.data;
  const { direction, paddingLeft, paddingRight } = getComputedStyle(element);
  const box = element.getBoundingClientRect();
  const [padL, padR] = [Number.parseFloat(paddingLeft), Number.parseFloat(paddingRight)];
  const [left, room] = [box.left / zoom + padL, Math.max(0, box.width / zoom - padL - padR)];
  // One more, because that one says where the last one ends.
  const allRows = rowsIn(rectsOf(node, 0, words.length), zoom);
  const sliced = allRows.slice(first, last + 1);
  const cap = clamp !== undefined ? Math.min(last - first, clamp) : last - first;
  const kept = sliced.slice(0, cap);
  const hasMoreLines = clamp !== undefined && allRows.length > first + clamp;
  const lastRow = kept.at(-1);
  const overflowsAcross =
    clamp !== undefined &&
    (element.scrollWidth > element.clientWidth + 0.5 ||
      (lastRow !== undefined && lastRow.right - lastRow.left > room + 0.25));
  const isClipped = hasMoreLines || overflowsAcross;
  const needed = sliced.slice(0, kept.length + 1);
  const starts = startsOf(node, needed, zoom, first === 0);
  const isRtl = direction === "rtl";
  const isApart = APART.test(words);
  const ellW = isClipped ? ellipsisWidth(element) : 0;
  const lines = kept.map((row, k): Line => {
    const from = starts[k] ?? 0;
    const next = starts[k + 1] ?? words.length;
    const isLast = isClipped && k === kept.length - 1;
    const [to, x, wide, hasEllipsis, cutBase, joins] = isLast
      ? clampedSpan(node, element, words, from, next, row, left, room, ellW, zoom, isRtl)
      : ([endOf(words, from, next), row.left - left, row.right - row.left, false, 0, false] as const);
    const origin = isLast ? left + x : row.left;
    const isOdd = !isLast && hasInside(node, from, to, next);
    const where = isOdd ? APART_OR_NOT_A_WORD : isApart ? APART : undefined;
    const sayOf = (start: number, end: number): Cut => {
      const all = [...rectsOf(node, start, end)].filter(
        ({ width, top, bottom }) =>
          width > 0 && (!isLast || Math.abs((top + bottom) / 2 / zoom - row.middle) < 3),
      );
      const at = Math.min(...all.map((rect) => rect.left)) / zoom - origin;
      return [inContext(words, start, end, isRtl), Number.isFinite(at) ? at : 0];
    };
    const baseCuts = where && cutsOf(words, from, to, where, sayOf);
    const cuts =
      baseCuts && hasEllipsis ? [...baseCuts, ["…", isRtl ? 0 : cutBase] as const] : baseCuts;
    return {
      from,
      to,
      x,
      wide,
      cuts,
      middle: row.middle,
      ...(hasEllipsis && { hasEllipsis }),
      ...(joins && { joins }),
    };
  });
  const isBroken = isClipped || starts.some((from, k) => k > 0 && words[from - 1] !== "\n");
  return { words, lines, isBroken, ...(isClipped && { isClipped }), isRtl };
}
function clampedSpan(
  node: Text,
  element: HTMLElement,
  words: string,
  from: number,
  next: number,
  row: Row,
  left: number,
  room: number,
  ellW: number,
  zoom: number,
  isRtl: boolean,
): readonly [
  to: number,
  x: number,
  wide: number,
  hasEllipsis: boolean,
  cutBase: number,
  joins: boolean,
] {
  const limit = next > from && words[next - 1] === "\n" ? next - 1 : next;
  const isZeroHide = hidesClipped(element);
  const measure =
    isZeroHide && isRtl
      ? (end: number): number => measureCanvas(element, words.slice(from, end), true)
      : (end: number): number => prefixWidth(node, from, end, row.middle, zoom);
  const overflows = row.right - row.left > room + 0.25;
  let [to, wide, hasEllipsis] = [limit, measure(limit), true];
  const stops = graphemeStops(words, from, limit);
  // WebKit collapses LTR graphemes hidden by `text-overflow: ellipsis` or `-webkit-line-clamp`
  // to 0px wide; binary-searching the last visible grapheme reads WebKit's exact cut directly.
  if (!isRtl && stops.length > 1 && isZeroHide) {
    let [low, high] = [0, stops.length - 1];
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (prefixWidth(node, stops[mid - 1] ?? from, stops[mid] ?? from, row.middle, zoom) > 0) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    to = stops[Math.max(1, low)] ?? from;
    wide = measure(to);
  } else {
    const rectsOnRow = overflows
      ? 0
      : [...rectsOf(node, from, limit)].filter(
          ({ width, top, bottom }) =>
            width > 0 && Math.abs((top + bottom) / 2 / zoom - row.middle) < 3,
        ).length;
    const avail =
      !overflows && rectsOnRow === 1
        ? isRtl
          ? row.right - left
          : Math.max(0, room - (row.left - left))
        : room;
    if (wide + ellW > avail + 0.1) {
      let [low, high] = [0, stops.length - 1];
      while (low < high) {
        const mid = (low + high + 1) >> 1;
        if (measure(stops[mid] ?? from) + ellW <= avail + 0.1) low = mid;
        else high = mid - 1;
      }
      if (low === 0 && stops.length > 1) {
        // Firefox drops "…" and raw-clips when even 1 grapheme + "…" exceeds `room`;
        // Chromium and WebKit keep 1 grapheme + "…" clipped to `room`.
        const dropsEllipsis = !isZeroHide && overflows && rectsOf(node, from, limit).length === 1;
        [to, hasEllipsis] = dropsEllipsis ? [limit, false] : [stops[1] ?? limit, true];
      } else {
        to = stops[low] ?? from;
      }
      wide = measure(to);
    }
  }
  const total = wide + (hasEllipsis ? ellW : 0);
  const x = isRtl
    ? overflows
      ? room - total
      : row.right - left - total
    : overflows
      ? 0
      : row.left - left;
  const joins =
    !isZeroHide &&
    hasEllipsis &&
    to > from &&
    to < limit &&
    RIGHT_TO_LEFT.test(words[to - 1] ?? "") &&
    RIGHT_TO_LEFT.test(words[to] ?? "");
  return [to, x, total, hasEllipsis, wide, joins];
}
function measureCanvas(element: HTMLElement, text: string, isRtl: boolean): number {
  if (text === "") {
    return 0;
  }
  const { fontWeight, fontSize, fontFamily, letterSpacing, textTransform } =
    getComputedStyle(element);
  measureCtx ??= document.createElement("canvas").getContext("2d") ?? undefined;
  if (!measureCtx) {
    return (Number.parseFloat(fontSize) || 16) * text.length * 0.6;
  }
  measureCtx.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  measureCtx.letterSpacing = letterSpacing === "normal" ? "0px" : letterSpacing;
  measureCtx.direction = isRtl ? "rtl" : "ltr";
  return measureCtx.measureText(textTransform === "uppercase" ? text.toLocaleUpperCase() : text)
    .width;
}
let hidesOverflow: boolean | undefined;
function hidesClipped(element: HTMLElement): boolean {
  if (hidesOverflow !== undefined) {
    return hidesOverflow;
  }
  const probe = document.createElement("span");
  probe.style.cssText =
    "position:absolute;visibility:hidden;width:20px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;white-space:pre;text-overflow:ellipsis;font:15px sans-serif";
  probe.textContent = "WWWWWWWW";
  (element.ownerDocument.body ?? element).append(probe);
  const node = probe.firstChild as Text;
  hidesOverflow = [...rectsOf(node, 7, 8)].every(({ width }) => width === 0);
  probe.remove();
  return hidesOverflow;
}
function prefixWidth(node: Text, from: number, to: number, middle: number, zoom: number): number {
  if (to <= from) {
    return 0;
  }
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const rect of rectsOf(node, from, to)) {
    if (rect.width > 0 && Math.abs((rect.top + rect.bottom) / 2 / zoom - middle) < 3) {
      low = Math.min(low, rect.left);
      high = Math.max(high, rect.right);
    }
  }
  return Number.isFinite(low) ? (high - low) / zoom : 0;
}
let segmenter: Intl.Segmenter | undefined;
/** Grapheme boundaries in `words.slice(from, to)` so truncation never splits surrogate pairs or emoji clusters. */
export function graphemeStops(words: string, from: number, to: number): readonly number[] {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const stops = [from];
  for (const { index, segment } of segmenter.segment(words.slice(from, to))) {
    stops.push(from + index + segment.length);
  }
  return stops;
}
let measureCtx: CanvasRenderingContext2D | undefined;
const ellipsisCache = new Map<string, number>();
/** How wide "…" is in this element's font, in CSS pixels, cached without touching the DOM. */
export function ellipsisWidth(element: HTMLElement): number {
  const { fontWeight, fontSize, fontFamily, letterSpacing } = getComputedStyle(element);
  const font = `${fontWeight} ${fontSize} ${fontFamily}`;
  const key = `${font}|${letterSpacing}`;
  const known = ellipsisCache.get(key);
  if (known !== undefined) {
    return known;
  }
  measureCtx ??= document.createElement("canvas").getContext("2d") ?? undefined;
  if (!measureCtx) {
    return Number.parseFloat(fontSize) || 16;
  }
  measureCtx.font = font;
  measureCtx.letterSpacing = letterSpacing === "normal" ? "0px" : letterSpacing;
  const wide = measureCtx.measureText("…").width;
  ellipsisCache.set(key, wide);
  return wide;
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
