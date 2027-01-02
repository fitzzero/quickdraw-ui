// Words of which some stand out, as pieces of a line: where each of them stands, asked from the browser as for all others (`ruler.ts`),
// and how they become shapes. Only the engine needs this. But it comes along with such words (`marks-kit.ts`), and not with the engine,
// or an app without any would load it as well.
import type { OwnWords, Stretch, Under } from "#engine/marks";
import type { Rect } from "#engine/shape";
import type { Color, Letters } from "#skin/skin";
import { inContext, RIGHT_TO_LEFT } from "#web/context";
import type { Pictures, Words } from "#web/pictures";
import type { Line, Lines, readText } from "#web/ruler";

/** Some words of one stretch that stand beside each other in a line. `nth` says which stretch. */
interface Strip extends Line {
  readonly nth: number;
}
/** Where the element with this tag is around a stretch, from the left of all the room and from the top of its line. */
interface Patch extends Rect {
  readonly nth: number;
  readonly tag: string;
}
/** The words of one text in a line. `before` says how many letters there are before that text. */
interface Own {
  readonly nth: number;
  readonly node: Text;
  readonly before: number;
  readonly line: Line;
}
interface Row {
  readonly middle: number;
  left: number;
  right: number;
  readonly all: Own[];
  readonly patches: Patch[];
}
/** The room that the words have in an element. */
interface Room {
  readonly zoom: number;
  readonly left: number;
  readonly top: number;
  readonly wide: number;
  readonly high: number;
  /** How high each line is, whatever stands in it. */
  readonly line: number;
  readonly isRtl: boolean;
}

export interface ClampMeasure {
  readonly lines: number;
  readonly ellipsis: (element: HTMLElement) => number;
  readonly stops: (words: string, from: number, to: number) => readonly number[];
}

/** Reads the lines in an element, text by text. All of them stand on the same height, whichever letters they have. */
export function read(
  marks: OwnWords,
  home: HTMLElement,
  zoom: number,
  readOne: typeof readText,
  clamp?: ClampMeasure,
): Lines {
  const room = roomIn(home, zoom);
  const nodes = textsIn(home);
  const words = nodes.map(({ data }) => data).join("");
  const collected = collectRows(nodes, words, home, zoom, room, readOne);
  const kept = clamp === undefined ? collected.rows : collected.rows.slice(0, clamp.lines);
  const lastRow = kept.at(-1);
  const isClipped = isRowClipped(home, collected.rows, lastRow, room, clamp);
  const isBroken = collected.isBroken || isClipped;
  addPatches(kept, home, nodes, room);
  const isMixed = RIGHT_TO_LEFT.test(words);
  const strips = kept.map(({ all }) => stripsOf(all, isMixed ? room : undefined));
  const ellipsis =
    isClipped && lastRow && clamp
      ? trimLastRow(lastRow, strips, kept.length - 1, home, room, clamp)
      : undefined;
  let joins = isMixed ? undefined : NOWHERE;
  const { isRtl } = room;
  return {
    ...{ words, isBroken, ...(isClipped && { isClipped }), isRtl },
    lines: kept.map(({ middle, left, right }, k) => ({
      ...{ from: 0, to: 0, x: left, wide: right - left, middle },
      ...(ellipsis && k === kept.length - 1 && { hasEllipsis: true }),
    })),
    put: (pictures, how, spot, shapes) => {
      const { look, ink, lit } = how;
      const { stretches, kit } = marks;
      const isLit = (nth: number): boolean => lit?.contains(nodes[nth] ?? null) === true;
      const lettersOf = ({ nth }: Pick<Strip, "nth">): readonly [Letters, Color] =>
        kit.lettersOf(look, stretches[nth] as Stretch, ink, isLit(nth));
      joins ??= joinsIn(words, strips.flat(), (strip, some) => {
        const [[letters], said] = [lettersOf(strip), sayIt(words, strip, isRtl, some)];
        return Math.abs(pictures.wideOf(said.words, letters, said.isRtl) - strip.wide);
      });
      paintRows(
        { marks, nodes, words, kept, strips, joins, isRtl, ellipsis, isLit, lettersOf },
        pictures,
        how,
        spot,
        shapes,
      );
    },
  };
}
function collectRows(
  nodes: readonly Text[],
  words: string,
  home: HTMLElement,
  zoom: number,
  room: Room,
  readOne: typeof readText,
): { readonly rows: Row[]; readonly isBroken: boolean } {
  const rows: Row[] = [];
  let [before, isBroken] = [0, false];
  for (const [nth, node] of nodes.entries()) {
    const own = readOne(node, home, zoom);
    isBroken ||= own.isBroken;
    for (const [k, line] of own.lines.entries()) {
      const { middle, x, wide } = line;
      const last = rows.at(-1);
      if (last && isIn(last, middle, room)) {
        widen(last, x, wide);
        last.all.push({ nth, node, before, line });
      } else {
        isBroken ||= k === 0 && before > 0 && words[before - 1] !== "\n";
        rows.push({
          middle,
          left: x,
          right: x + wide,
          all: [{ nth, node, before, line }],
          patches: [],
        });
      }
    }
    before += node.length;
  }
  return { rows, isBroken };
}
const isRowClipped = (
  home: HTMLElement,
  rows: readonly Row[],
  lastRow: Row | undefined,
  room: Room,
  clamp?: ClampMeasure,
): boolean =>
  clamp !== undefined &&
  (rows.length > clamp.lines ||
    home.scrollWidth > home.clientWidth + 0.5 ||
    (lastRow !== undefined && lastRow.right - lastRow.left > room.wide + 0.25));

interface Painted {
  readonly marks: OwnWords;
  readonly nodes: readonly Text[];
  readonly words: string;
  readonly kept: readonly Row[];
  readonly strips: readonly (readonly Strip[])[];
  readonly joins: Joins;
  readonly isRtl: boolean;
  readonly ellipsis: { readonly x: number } | undefined;
  readonly isLit: (nth: number) => boolean;
  readonly lettersOf: (strip: Pick<Strip, "nth">) => readonly [Letters, Color];
}
function paintRows(
  {
    marks: { stretches, kit },
    words,
    kept,
    strips,
    joins,
    isRtl,
    ellipsis,
    isLit,
    lettersOf,
  }: Painted,
  pictures: Pictures,
  { look, ink }: Parameters<NonNullable<Lines["put"]>>[1],
  { x, y, place, room: boxRoom }: Parameters<NonNullable<Lines["put"]>>[2],
  shapes: Parameters<NonNullable<Lines["put"]>>[3],
): void {
  const hasLetters = ({ from, to }: Strip): boolean => words.slice(from, to).trim() !== "";
  for (const [k, { patches }] of kept.entries()) {
    const top = y + k * look.words.line;
    for (const { nth, tag, ...rect } of patches) {
      const { fill, round } = kit.patchOf(look, stretches[nth] as Stretch, tag, ink, isLit(nth));
      if (fill % 256 > 0)
        shapes.box({ ...rect, x: x + rect.x, y: top + rect.y }, { place, fill, round });
    }
    for (const { nth, x: left, wide } of strips[k] ?? []) {
      const under = kit.underOf(look, stretches[nth] as Stretch, ink, isLit(nth));
      if (under) {
        const [down, high] = belowIn(pictures, look.words, under);
        shapes.box({ x: x + left, y: top + down, wide, high }, { place, fill: under.ink });
      }
    }
    for (const strip of (strips[k] ?? []).filter(hasLetters)) {
      const [letters, own] = lettersOf(strip);
      const line = { ...sayIt(words, strip, isRtl, joins), letters, ink: own, on: look.words };
      const stripRoom = boxRoom === undefined ? undefined : Math.max(0, boxRoom - strip.x);
      pictures.put(line, { x: x + strip.x, y: top, place, room: stripRoom }, shapes);
    }
    if (ellipsis && k === kept.length - 1) {
      const ellRoom = boxRoom === undefined ? undefined : Math.max(0, boxRoom - ellipsis.x);
      pictures.put(
        { words: "…", letters: look.words, ink, isRtl },
        { x: x + ellipsis.x, y: top, place, room: ellRoom },
        shapes,
      );
    }
  }
}
type Span = { readonly left: number; readonly right: number };
const edgeOf = (span: Span, room: Room): number =>
  room.isRtl ? room.wide - span.left : span.right;

function extendSpaces(own: Own, middle: number, room: Room): number {
  const { node, line } = own;
  let end = line.to;
  while (
    end < node.length &&
    node.data[end] === " " &&
    spanOnLine(node, end, end + 1, middle, room)
  ) {
    end++;
  }
  return end;
}
function cutStopIn(
  node: Text,
  from: number,
  stops: readonly number[],
  middle: number,
  room: Room,
  limit: number,
  isTruncated: boolean,
): number {
  let [low, high] = [0, stops.length - 1];
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    const fits = isTruncated
      ? spanOnLine(node, stops[mid - 1] ?? from, stops[mid] ?? from, middle, room) !== undefined
      : (() => {
          const part = spanOnLine(node, from, stops[mid] ?? from, middle, room);
          return (part ? edgeOf(part, room) : 0) <= limit;
        })();
    if (fits) low = mid;
    else high = mid - 1;
  }
  return low;
}
function trimPatches(patches: Patch[], maxWide: number): void {
  for (let i = patches.length - 1; i >= 0; i--) {
    const p = patches[i] as Patch;
    const x = Math.max(0, p.x);
    const right = Math.min(maxWide, p.x + p.wide);
    if (right <= x + 0.1) patches.splice(i, 1);
    else patches[i] = { ...p, x, wide: right - x };
  }
}
function patchEdgeOf(patches: readonly Patch[], nth: number, room: Room): number | undefined {
  let far: number | undefined;
  for (const p of patches) {
    if (p.nth === nth) {
      const edge = room.isRtl ? room.wide - p.x : p.x + p.wide;
      far = far === undefined ? edge : Math.max(far, edge);
    }
  }
  return far;
}
function trimOwn(
  own: Own,
  middle: number,
  room: Room,
  ellW: number,
  clamp: ClampMeasure,
  isEmpty: boolean,
  patchFar: number | undefined,
): readonly [fit: boolean, to: number, span: Span | undefined, hasEllipsis: boolean] {
  const { node, line } = own;
  const end = extendSpaces(own, middle, room);
  const span = spanOnLine(node, line.from, end, middle, room);
  if (!span) {
    // Hidden behind WebKit's ellipsis: stop before this stretch rather than scanning past it.
    return end > line.from ? [false, line.from, undefined, true] : [true, end, undefined, true];
  }
  const stops = clamp.stops(node.data, line.from, end);
  const isTruncated =
    stops.length > 1 && !spanOnLine(node, stops[stops.length - 2] ?? line.from, end, middle, room);
  const limit = room.wide - ellW + 0.01;
  const fullEdge = Math.max(edgeOf(span, room), patchFar ?? 0);
  if (!isTruncated && fullEdge <= limit) return [true, end, span, true];
  const low = cutStopIn(node, line.from, stops, middle, room, limit, isTruncated);
  const fellBack = low === 0 && isEmpty && stops.length > 1;
  const cutTo = fellBack ? (stops[1] ?? end) : (stops[low] ?? line.from);
  const part = cutTo > line.from ? spanOnLine(node, line.from, cutTo, middle, room) : undefined;
  return [false, cutTo, part, isTruncated || !fellBack];
}
/** On WebKit, partial ranges round edges to whole CSS pixels; keep full-node `line` edges when they agree. */
const exactSpan = (span: Span, line: Line, isRtl: boolean): readonly [x: number, right: number] => [
  !isRtl && Math.abs(span.left - line.x) < 1 ? line.x : span.left,
  isRtl && Math.abs(span.right - (line.x + line.wide)) < 1 ? line.x + line.wide : span.right,
];
function trimLastRow(
  row: Row,
  strips: (readonly Strip[])[],
  idx: number,
  home: HTMLElement,
  room: Room,
  clamp: ClampMeasure,
): { readonly x: number } | undefined {
  const { wide: maxWide, isRtl } = room;
  const ellW = clamp.ellipsis(home);
  const kept: Strip[] = [];
  let [cutEdge, hasEllipsis] = [isRtl ? maxWide : 0, true];
  for (const own of row.all) {
    const patchFar = patchEdgeOf(row.patches, own.nth, room);
    const [fit, to, span, ell] = trimOwn(
      own,
      row.middle,
      room,
      ellW,
      clamp,
      kept.length === 0,
      patchFar,
    );
    if (span) {
      const { nth, before, line } = own;
      const [x, right] = exactSpan(span, line, isRtl);
      kept.push({ ...line, from: before + line.from, to: before + to, x, wide: right - x, nth });
      const end =
        fit && patchFar !== undefined ? (isRtl ? maxWide - patchFar : patchFar) : undefined;
      cutEdge = isRtl ? Math.min(cutEdge, x, end ?? x) : Math.max(cutEdge, right, end ?? right);
    }
    if (!fit) {
      hasEllipsis = ell;
      break;
    }
  }
  strips[idx] = kept;
  trimPatches(row.patches, maxWide);
  const ellX = isRtl ? Math.max(0, cutEdge - ellW) : cutEdge;
  const ends = [...kept.map((s) => s.x), ...(hasEllipsis ? [ellX] : [])];
  const fars = [...kept.map((s) => s.x + s.wide), ...(hasEllipsis ? [ellX + ellW] : [])];
  [row.left, row.right] = [Math.min(...ends, cutEdge), Math.max(...fars, cutEdge)];
  return hasEllipsis ? { x: ellX } : undefined;
}
function spanOnLine(
  node: Text,
  from: number,
  to: number,
  middle: number,
  { zoom, left, line }: Room,
): { readonly left: number; readonly right: number } | undefined {
  if (to <= from) {
    return undefined;
  }
  const slack = Math.max(3, line / 2);
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const rect of rectsOf(node, from, to)) {
    if (rect.width > 0 && Math.abs(middleOf(rect) / zoom - middle) < slack) {
      low = Math.min(low, rect.left / zoom - left);
      high = Math.max(high, rect.right / zoom - left);
    }
  }
  return Number.isFinite(low) ? { left: low, right: high } : undefined;
}
/** How far down in its line of the text the one below a link begins, and how thick it is: as many whole pixels of the screen everywhere. */
function belowIn(
  pictures: Pictures,
  letters: Letters,
  { thick, far }: Under,
): readonly [down: number, high: number] {
  const { scale } = pictures;
  const [down, high] = [far, thick].map((size) => Math.round(size * scale)) as [number, number];
  return [(pictures.baseOf(letters) + down) / scale, Math.max(1, high) / scale];
}
function roomIn(home: HTMLElement, zoom: number): Room {
  const { direction, paddingLeft, paddingRight, paddingTop, paddingBottom, lineHeight } =
    getComputedStyle(home);
  const [padL, padR, above, below, line] = [
    paddingLeft,
    paddingRight,
    paddingTop,
    paddingBottom,
    lineHeight,
  ].map(Number.parseFloat) as [number, number, number, number, number];
  const { left, top, width, height } = home.getBoundingClientRect();
  return {
    ...{ zoom, line, isRtl: direction === "rtl" },
    ...{ left: left / zoom + padL, top: top / zoom + above },
    ...{ wide: Math.max(0, width / zoom - padL - padR), high: height / zoom - above - below },
  };
}
const isIn = ({ middle }: Row, other: number, { line }: Room): boolean =>
  Math.abs(middle - other) < line / 2;
function widen(row: Row, x: number, wide: number): void {
  [row.left, row.right] = [Math.min(row.left, x), Math.max(row.right, x + wide)];
}
/** Finds the elements in which words stand out, line by line. They can have some room at both sides of their words. */
function addPatches(
  rows: readonly Row[],
  home: HTMLElement,
  nodes: readonly Text[],
  room: Room,
): void {
  const { zoom, left, line } = room;
  // All lines stand in the middle of what is there.
  const top = room.top + Math.max(0, room.high - rows.length * line) / 2;
  // Texts and elements come in the same order. With thousands of them, nobody may look through all texts for each element.
  let nth = 0;
  for (const element of home.querySelectorAll("*")) {
    while (nth < nodes.length - 1 && !element.contains(nodes[nth] as Text)) {
      nth++;
    }
    const tag = element.localName;
    for (const rect of element.getClientRects()) {
      const k = rows.findIndex((one) => isIn(one, middleOf(rect) / zoom, room));
      const row = rows[k];
      if (row) {
        const [x, y] = [rect.left / zoom - left, rect.top / zoom - top - k * line];
        const [wide, high] = [rect.width / zoom, rect.height / zoom];
        row.patches.push({ nth, tag, x, y, wide, high });
        widen(row, x, wide);
      }
    }
  }
}
/** What is to be drawn in a line. With `room`, some of the words are read from the right. */
const stripsOf = (all: readonly Own[], room: Room | undefined): readonly Strip[] =>
  all.flatMap(({ nth, node, before, line }, k) => {
    // Where another one goes on behind it, all of its room counts. At the end of a line, nobody sees that.
    const own = k < all.length - 1 ? { ...line, to: node.length } : line;
    return (room ? piecesOf(node, own, room) : [own]).map((one) => ({
      ...one,
      ...{ from: before + one.from, to: before + one.to, nth },
    }));
  });
/**
 * Where a line is read from both sides, others can stand between words that follow each other. So each piece that stands alone goes to its
 * own place. For a part of a text, Safari only says in whole pixels where it is. What it says about all of it counts where both agree.
 */
function piecesOf(node: Text, { from, to, middle }: Line, { zoom, left }: Room): readonly Line[] {
  const seen = [...rectsOf(node, from, to)].sort((one, other) => one.left - other.left);
  const gaps = seen.filter(({ right }, k) => (seen[k + 1]?.left ?? right) - right > 0.5);
  const starts = [from];
  let last: number | undefined;
  for (let at = from; at < to && gaps.length > 0; at++) {
    const [letter] = rectsOf(node, at, at + 1);
    const here = letter && gaps.filter(({ right }) => right < letter.left + letter.width / 2);
    if (last !== undefined && here && here.length !== last) {
      starts.push(at);
    }
    last = here?.length ?? last;
  }
  const exact = rectsOf(node, 0, node.length).filter(
    (rect) => Math.abs(middleOf(rect) / zoom - middle) < 1,
  );
  return starts.flatMap((start, k): readonly Line[] => {
    const end = starts[k + 1] ?? to;
    const own = rectsOf(node, start, end);
    const about = Math.min(...own.map((rect) => rect.left));
    const x = exact.find((rect) => Math.abs(rect.left - about) < 1)?.left ?? about;
    const wide = own.reduce((sum, { width }) => sum + width, 0) / zoom;
    return own.length === 0 ? [] : [{ from: start, to: end, x: x / zoom - left, wide, middle }];
  });
}

/** The numbers of some letters. There, one joins with the letter before it, although that stands in another strip. */
type Joins = ReadonlySet<number>;
const NOWHERE: Joins = new Set();
/** Whether all of these letters are read from the right. Then it's the same from whichever side the line is read. */
const isAllRight = (words: string): boolean =>
  [...words].every((letter) => letter === " " || RIGHT_TO_LEFT.test(letter)) &&
  /[\p{L}\p{M}]$/u.test(words);
/** The words of a strip as a canvas needs them. */
function sayIt(
  words: string,
  { from, to, cuts }: Strip,
  isRtl: boolean,
  joins: Joins,
): Pick<Words, "words" | "cuts" | "isRtl"> {
  const own = words.slice(from, to);
  if (cuts) {
    return { words: own, cuts, isRtl };
  }
  // Nobody sees this sign. A letter beside it looks as if there was another one.
  const [start, end] = [from, to].map((at) => (joins.has(at) ? "\u200d" : "")) as [string, string];
  const said = `${start}${own}${end}`;
  // Before a letter, Firefox only knows it in a canvas that is read from the right.
  const isRight = isRtl || (start !== "" && isAllRight(own));
  const all = words.slice(0, from) + said + words.slice(to);
  return { words: inContext(all, from, from + said.length, isRight), isRtl: isRight };
}
/**
 * Arabic letters join, also where one stretch ends and the next one begins. Some browsers always keep that there, and others only where
 * both have the same letters. None of them says so. But a letter that joins is seldom as wide as one that doesn't, and it's always both
 * or none. `offBy` says how far a strip is from its width on the page when it joins in these places.
 */
function joinsIn(
  words: string,
  strips: readonly Strip[],
  offBy: (strip: Strip, joins: Joins) => number,
): Joins {
  const isRead = (at: number): boolean => RIGHT_TO_LEFT.test(words[at] ?? "");
  const joins = new Set<number>();
  /** Which strip ends at a letter. When two do, it's the first one: the other one has no letters. */
  const ends = new Map([...strips].reverse().map((one) => [one.to, one]));
  for (const next of strips) {
    const { from: at } = next;
    const last = ends.get(at);
    if (last && isRead(at - 1) && isRead(at)) {
      // What they do at their other ends is another matter.
      const least = (strip: Strip, here: readonly number[], other: number): number =>
        Math.min(offBy(strip, new Set(here)), offBy(strip, new Set([...here, other])));
      const off = (here: readonly number[]): number =>
        least(last, here, last.from) + least(next, here, next.to);
      if (off([at]) < off([]) - 0.01) {
        joins.add(at);
      }
    }
  }
  return joins;
}

const textsIn = (home: Node): readonly Text[] =>
  [...home.childNodes].flatMap((one) => (one instanceof Text ? one : textsIn(one)));
/** Only made with the first ones, because a server loads this file too, and has no document. */
let range: Range | undefined;
/** Where one sees these letters. At its end, a line has some that nobody does. */
function rectsOf(node: Text, from: number, to: number): readonly DOMRect[] {
  range ??= document.createRange();
  range.setStart(node, from);
  range.setEnd(node, to);
  return [...range.getClientRects()].filter(({ width }) => width > 0);
}
const middleOf = ({ top, bottom }: DOMRect): number => (top + bottom) / 2;
