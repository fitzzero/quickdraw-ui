// Truncation measurement for line-clamped text on the browser's HTML twin, matching Chromium,
// Firefox, and WebKit cuts (including RTL Arabic shaping and grapheme boundaries).
import { inContext, RIGHT_TO_LEFT } from "#web/context";

export { inContext, RIGHT_TO_LEFT };

export interface RowBox {
  readonly middle: number;
  readonly left: number;
  readonly right: number;
}
export interface ClampedSpan {
  readonly to: number;
  readonly x: number;
  readonly wide: number;
  readonly hasEllipsis: boolean;
  readonly cutBase: number;
  readonly joins: boolean;
}
export type RectsOf = (node: Text, from: number, to: number) => DOMRectList;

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
  const said = textTransform === "uppercase" ? text.toLocaleUpperCase() : text;
  return measureCtx.measureText(said).width;
}

let hidesOverflow: boolean | undefined;
/** Whether this browser collapses LTR graphemes hidden behind `text-overflow: ellipsis` to 0px wide (WebKit). */
function hidesClipped(element: HTMLElement, rectsOf: RectsOf): boolean {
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

function prefixWidth(
  rectsOf: RectsOf,
  node: Text,
  from: number,
  to: number,
  middle: number,
  zoom: number,
): number {
  if (to <= from) {
    return 0;
  }
  let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const rect of rectsOf(node, from, to)) {
    if (rect.width > 0 && Math.abs((rect.top + rect.bottom) / 2 / zoom - middle) < 3) {
      low = Math.min(low, rect.left);
      high = Math.max(high, rect.right);
    }
  }
  return Number.isFinite(low) ? (high - low) / zoom : 0;
}

function visibleStop(
  rectsOf: RectsOf,
  node: Text,
  stops: readonly number[],
  from: number,
  middle: number,
  zoom: number,
): number {
  let [low, high] = [0, stops.length - 1];
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    const wide = prefixWidth(
      rectsOf,
      node,
      stops[mid - 1] ?? from,
      stops[mid] ?? from,
      middle,
      zoom,
    );
    if (wide > 0) low = mid;
    else high = mid - 1;
  }
  return stops[Math.max(1, low)] ?? from;
}

function fitStop(
  stops: readonly number[],
  from: number,
  avail: number,
  ellW: number,
  measure: (end: number) => number,
): number {
  let [low, high] = [0, stops.length - 1];
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (measure(stops[mid] ?? from) + ellW <= avail + 0.1) low = mid;
    else high = mid - 1;
  }
  return low;
}

function availableRoom(
  rectsOf: RectsOf,
  node: Text,
  from: number,
  limit: number,
  row: RowBox,
  left: number,
  room: number,
  zoom: number,
  isRtl: boolean,
  overflows: boolean,
): number {
  if (overflows) {
    return room;
  }
  const onRow = [...rectsOf(node, from, limit)].filter(
    ({ width, top, bottom }) => width > 0 && Math.abs((top + bottom) / 2 / zoom - row.middle) < 3,
  ).length;
  if (onRow !== 1) {
    return room;
  }
  return isRtl ? row.right - left : Math.max(0, room - (row.left - left));
}

export interface ClampInput {
  readonly rectsOf: RectsOf;
  readonly node: Text;
  readonly element: HTMLElement;
  readonly words: string;
  readonly from: number;
  readonly next: number;
  readonly row: RowBox;
  readonly left: number;
  readonly room: number;
  readonly ellW: number;
  readonly zoom: number;
  readonly isRtl: boolean;
}

function cutWithMeasure(
  input: ClampInput,
  limit: number,
  stops: readonly number[],
  isZeroHide: boolean,
  overflows: boolean,
  measure: (end: number) => number,
): readonly [to: number, wide: number, hasEllipsis: boolean] {
  const { rectsOf, node, from, row, left, room, ellW, zoom, isRtl } = input;
  const full = measure(limit);
  const avail = availableRoom(rectsOf, node, from, limit, row, left, room, zoom, isRtl, overflows);
  if (full + ellW <= avail + 0.1) return [limit, full, true];
  const low = fitStop(stops, from, avail, ellW, measure);
  if (low === 0 && stops.length > 1) {
    const drops = !isZeroHide && overflows && rectsOf(node, from, limit).length === 1;
    const to = drops ? limit : (stops[1] ?? limit);
    return [to, measure(to), !drops];
  }
  const to = stops[low] ?? from;
  return [to, measure(to), true];
}

const joinsAt = (words: string, from: number, to: number, limit: number): boolean =>
  to > from &&
  to < limit &&
  RIGHT_TO_LEFT.test(words[to - 1] ?? "") &&
  RIGHT_TO_LEFT.test(words[to] ?? "");

/** Computes the surviving grapheme prefix, position, ellipsis flag, and RTL join flag for a clipped last line. */
export function clampedSpan(input: ClampInput): ClampedSpan {
  const { rectsOf, node, element, words, from, next, row, left, room, ellW, zoom, isRtl } = input;
  const limit = next > from && words[next - 1] === "\n" ? next - 1 : next;
  const isZeroHide = hidesClipped(element, rectsOf);
  const measure =
    isZeroHide && isRtl
      ? (end: number): number => measureCanvas(element, words.slice(from, end), true)
      : (end: number): number => prefixWidth(rectsOf, node, from, end, row.middle, zoom);
  const overflows = row.right - row.left > room + 0.25;
  const stops = graphemeStops(words, from, limit);
  const [to, wide, hasEllipsis] =
    !isRtl && stops.length > 1 && isZeroHide
      ? (() => {
          const cut = visibleStop(rectsOf, node, stops, from, row.middle, zoom);
          return [cut, measure(cut), true] as const;
        })()
      : cutWithMeasure(input, limit, stops, isZeroHide, overflows, measure);
  const total = wide + (hasEllipsis ? ellW : 0);
  const x = isRtl
    ? overflows
      ? room - total
      : row.right - left - total
    : overflows
      ? 0
      : row.left - left;
  const joins = !isZeroHide && hasEllipsis && joinsAt(words, from, to, limit);
  return { to, x, wide: total, hasEllipsis, cutBase: wide, joins };
}
