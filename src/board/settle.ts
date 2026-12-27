// Pushes obstacles along one direction in one pass so nothing lies on anything else, desk and phone
// pairs stay together, arrow labels fit between neighbors, and rows move as one unit.
import {
  center,
  end,
  meet,
  other,
  type Point,
  type Rect,
  size,
  spanOf,
  start,
  type Way,
} from "#board/rect";
import { clusterRows, type RowCluster, type Spot } from "#board/rows";
import { PAGE_GAP, WORDS_GAP } from "#board/view";
import type { Tree } from "#bones/tree";

export const [PAIR_GAP, BESIDE, BELOW, WORD_X, WORD_Y] = [60, 160, 220, 64, 48];
const NOTE_GAP: Point = [16, 12];
const NOTE_STEP: Point = [24, 16];
const WORD_PUSH: Point = [WORD_X, 80];

export type Axis = readonly [way: Way, sign: 1 | -1, name: string];
export const BELOW_AXIS: Axis = [1, 1, "below"];
export const DIRS: readonly Axis[] = [
  [0, 1, "right of"],
  [0, -1, "left of"],
  BELOW_AXIS,
  [1, -1, "above"],
];

export const SIDE_LEAD = /^(?:to the\s+(?=right of\b|left of\b)|\d+(?:\.\d+)?(?: ?px)?\s+)/i;
export const SIDE_WORDS = "right of|left of|above|below|under|beneath|next to|beside";

const SIDE_TABLE: readonly (readonly [phrase: string, axis: Axis])[] = [
  ["right of", [0, 1, "right of"]],
  ["next to", [0, 1, "right of"]],
  ["beside", [0, 1, "right of"]],
  ["left of", [0, -1, "left of"]],
  ["below", BELOW_AXIS],
  ["under", BELOW_AXIS],
  ["beneath", BELOW_AXIS],
  ["above", [1, -1, "above"]],
];

export function readSideAxis(clause: string): readonly [Axis, string] | undefined {
  const norm = clause.replace(SIDE_LEAD, "").trim();
  const low = norm.toLowerCase();
  for (const [phrase, axis] of SIDE_TABLE) {
    if (low === phrase || low.startsWith(`${phrase} `)) {
      return [axis, norm.slice(phrase.length).trim()];
    }
  }
  return undefined;
}

export type ArrowGaps = ReadonlyMap<string, number>;

export const pairKey = (a: string, b: string): string => (a < b ? `${a}\0${b}` : `${b}\0${a}`);

export function isPair(left: string, right: string): boolean {
  if (!right.startsWith(`${left} `)) {
    return false;
  }
  const extra = right.slice(left.length + 1).trim();
  return extra.length > 0 && !/\s/.test(extra);
}

export function arrowGap(does: string): number {
  const text = does.trim();
  if (text === "") {
    return 0;
  }
  const wide = Math.ceil(
    [...text].reduce((s, c) => s + (c === " " ? 6.5 : c > "~" ? 22 : 13.5), 0),
  );
  return wide + PAIR_GAP;
}

export function arrowGapsOf(tree: Tree): ArrowGaps {
  const map = new Map<string, number>();
  for (const { from, to, does } of tree.arrows) {
    const a = from.split(".", 1)[0] ?? "";
    const b = to.split(".", 1)[0] ?? "";
    if (a !== "" && b !== "" && a !== b) {
      const g = arrowGap(does);
      const k = pairKey(a, b);
      if (g > (map.get(k) ?? 0)) {
        map.set(k, g);
      }
    }
  }
  return map;
}

export function pageGapX(left: string, right: string, arrows?: ArrowGaps): number {
  if (isPair(left, right)) {
    return PAIR_GAP;
  }
  return Math.max(BESIDE, arrows?.get(pairKey(left, right)) ?? 0);
}

export function nonPairShiftIndex(pages: readonly Spot[], minAfter: number, j: number): number {
  let at = j;
  while (at > minAfter && isPair((pages[at - 1] as Spot).key, (pages[at] as Spot).key)) {
    at--;
  }
  return at;
}

/** Puts pages side by side, the first one here. Between two of them there is room for the words of their arrow. */
export function layRow(pages: readonly Spot[], [left, top]: Point, arrows: ArrowGaps): void {
  let x = left;
  pages.forEach((page, k) => {
    const before = pages[k - 1];
    x += before ? pageGapX(before.key, page.key, arrows) : 0;
    [page.x, page.y] = [x, top];
    x += page.wide;
  });
  pages.forEach((one, i) => {
    for (const [j, two] of [...pages.entries()].slice(i + 2)) {
      const extra = (arrows.get(pairKey(one.key, two.key)) ?? 0) - (two.x - end(one, 0));
      if (extra > 0) {
        for (const page of pages.slice(nonPairShiftIndex(pages, i + 1, j))) {
          page.x += extra;
        }
      }
    }
  });
}

export function widenRowArrows(spots: readonly Spot[], arrows: ArrowGaps): boolean {
  if (arrows.size === 0) {
    return false;
  }
  let widened = false;
  for (const c of clusterRows(spots)) {
    for (let i = 0; i < c.pages.length; i++) {
      for (let j = i + 1; j < c.pages.length; j++) {
        const left = c.pages[i] as Spot;
        const right = c.pages[j] as Spot;
        if (isPair(left.key, right.key)) {
          continue;
        }
        const need = arrows.get(pairKey(left.key, right.key)) ?? 0;
        const have = right.x - end(left, 0);
        if (need > have) {
          shiftRightFrom(c, nonPairShiftIndex(c.pages, i + 1, j), need - have);
          widened = true;
        }
      }
    }
  }
  return widened;
}

function shiftRightFrom(c: RowCluster, fromAt: number, dx: number): void {
  const edge = (c.pages[fromAt] as Spot).x;
  for (const p of c.pages.slice(fromAt)) {
    p.x += dx;
  }
  for (const n of c.notes) {
    if (n.x >= edge) {
      n.x += dx;
    }
  }
}

export function spotGap(m: Spot, p: Spot, way: Way, sign: 1 | -1, arrows?: ArrowGaps): number {
  if (m.note && p.note) {
    return NOTE_STEP[way];
  }
  if (m.note || p.note) {
    return way === 0 ? WORD_X : WORD_Y;
  }
  if (way === 1) {
    return BELOW;
  }
  return sign > 0 ? pageGapX(p.key, m.key, arrows) : pageGapX(m.key, p.key, arrows);
}

const pushGapAt = (m: Spot, p: Spot, way: Way, sign: 1 | -1, arrows?: ArrowGaps): number =>
  way === 1 && (m.note !== undefined) !== (p.note !== undefined)
    ? WORD_PUSH[1]
    : spotGap(m, p, way, sign, arrows);

const clearGap = (a: Spot, b: Spot): Point =>
  a.note && b.note ? NOTE_GAP : a.note || b.note ? WORDS_GAP : PAGE_GAP;

export const moveBy = (s: Spot, way: Way, d: number): void => {
  if (way === 0) {
    s.x += d;
  } else {
    s.y += d;
  }
};

interface Unit {
  readonly box: Rect;
  readonly span: Rect;
  readonly spots: readonly Spot[];
}

type SplitFor = readonly [way: Way, sign: 1 | -1, anchor: Rect, target: Spot];

function unitsOf(rest: readonly Spot[], splitFor?: SplitFor): readonly Unit[] {
  const clusters = clusterRows(rest);
  const grouped = new Set<Spot>();
  const units: Unit[] = [];
  for (const c of clusters) {
    const all = [...c.pages, ...c.notes];
    for (const s of all) {
      grouped.add(s);
    }
    if (splitFor && all.includes(splitFor[3])) {
      const [way, sign, anchor] = splitFor;
      const stay = all.filter((s) => !isAhead(s, anchor, way, sign));
      const go = all.filter((s) => isAhead(s, anchor, way, sign));
      if (stay.length > 0) {
        units.push({ box: spanOf(stay), span: spanOf(stay), spots: stay });
      }
      if (go.length > 0) {
        units.push({ box: spanOf(go), span: spanOf(go), spots: go });
      }
    } else {
      units.push({ box: spanOf(c.pages), span: spanOf(all), spots: all });
    }
  }
  for (const s of rest) {
    if (!grouped.has(s)) {
      units.push({ box: s, span: s, spots: [s] });
    }
  }
  return units;
}

/** Moves an entire row cluster above or below another row or target, shifting rows below to make room. */
export function settleRow(
  spots: readonly Spot[],
  axis: Axis,
  src: RowCluster,
  target: Spot,
  arrows?: ArrowGaps,
): void {
  const own = [...src.pages, ...src.notes];
  const pin = new Set(own);
  const rest = spots.filter((s) => !pin.has(s));
  const [way, sign] = axis;
  const dst = clusterRows(rest).find((c) => c.pages.includes(target) || c.notes.includes(target));
  const dstBox = dst ? spanOf(dst.pages) : target;
  const dstAll = dst ? [...dst.pages, ...dst.notes] : [target];
  const srcBox = spanOf(src.pages);
  if (way === 0) {
    const [srcSpan, dstSpan] = [spanOf(own), spanOf(dstAll)];
    const dx =
      sign > 0
        ? end(dstSpan, 0) + BESIDE - srcSpan.x
        : dstSpan.x - BESIDE - srcSpan.wide - srcSpan.x;
    for (const m of own) {
      m.x += dx;
      m.y += dstBox.y - srcBox.y;
    }
    settle(spots, axis, own, dstSpan, undefined, arrows);
    return;
  }
  const dstSet = new Set(dstAll);
  const isDst = (u: Unit): boolean => u.spots.some((s) => dstSet.has(s));
  const units = unitsOf(rest);
  const above =
    sign < 0
      ? units.filter((u) => !isDst(u) && center(u.box, 1) < center(dstBox, 1))
      : units.filter((u) => isDst(u) || center(u.box, 1) <= center(dstBox, 1));
  const below = units.filter((u) => !above.includes(u));
  const [dx, dy] = [dstBox.x - srcBox.x, (sign < 0 ? dstBox.y : end(dstBox, 1) + BELOW) - srcBox.y];
  for (const m of own) {
    m.x += dx;
    m.y += dy;
  }
  const fixedSpots = above.flatMap((u) => u.spots);
  shiftSpots(own, fixedSpots, 1, 1, true, arrows);
  pushUnits(below, [...fixedSpots, ...own], 1, own, arrows);
}

/** Pushes along one direction in one pass, moving untouched rows vertically as a single unit. */
export function settle(
  spots: readonly Spot[],
  [way, sign]: Axis,
  own: readonly Spot[],
  anchor?: Rect,
  target?: Spot,
  arrows?: ArrowGaps,
): void {
  const pin = new Set(own);
  const rest = spots.filter((s) => !pin.has(s));
  if (way === 0 && anchor) {
    const units = unitsOf(rest);
    const inRow = (u: Unit): boolean =>
      target
        ? u.spots.includes(target)
        : meet(u.box, anchor, 1) >= Math.min(u.box.high, anchor.high) * 0.5;
    const above = units.filter((u) => !inRow(u) && center(u.box, 1) < center(anchor, 1));
    const below = units.filter((u) => !inRow(u) && center(u.box, 1) >= center(anchor, 1));
    const band = [...units.filter(inRow).flatMap((u) => u.spots), ...own];
    const moved = settleAcross(band, sign, own, anchor, arrows);
    settleDownOrUp(above, band, -1, undefined, moved, arrows);
    settleDownOrUp(below, [...band, ...above.flatMap((u) => u.spots)], 1, undefined, moved, arrows);
    return;
  }
  const splitFor: SplitFor | undefined = anchor && target ? [way, sign, anchor, target] : undefined;
  settleDownOrUp(unitsOf(rest, splitFor), own, sign, anchor, own, arrows);
}

function settleAcross(
  spots: readonly Spot[],
  sign: 1 | -1,
  own: readonly Spot[],
  anchor: Rect,
  arrows?: ArrowGaps,
): readonly Spot[] {
  const pin = new Set(own);
  const order = (a: Rect, b: Rect): number => (sign > 0 ? a.x - b.x : end(b, 0) - end(a, 0));
  const rest = spots.filter((s) => !pin.has(s));
  const ahead = rest.filter((b) => isAhead(b, anchor, 0, sign));
  const fixed = rest.filter((b) => !isAhead(b, anchor, 0, sign));
  shiftSpots(own, fixed.sort(order), 0, sign, false, arrows);
  const placed = [...fixed, ...own];
  const active = new Set(own);
  for (const b of ahead.sort(order)) {
    if ([...active].some((a) => hitsAt(b, b.x, a, 0, sign, false, arrows))) {
      b.x += groupShift([b], placed, 0, sign, false, arrows);
      active.add(b);
    }
    placed.push(b);
  }
  return [...active];
}

function settleDownOrUp(
  units: readonly Unit[],
  own: readonly Spot[],
  sign: 1 | -1,
  anchor: Rect | undefined,
  seed: readonly Spot[],
  arrows?: ArrowGaps,
): void {
  const order = (a: Unit, b: Unit): number =>
    sign > 0 ? a.span.y - b.span.y : end(b.span, 1) - end(a.span, 1);
  const ahead = anchor ? units.filter((u) => isAhead(u.box, anchor, 1, sign)) : [...units];
  const fixed = anchor ? units.filter((u) => !isAhead(u.box, anchor, 1, sign)) : [];
  const fixedSpots = fixed.sort(order).flatMap((u) => u.spots);
  shiftSpots(own, fixedSpots, 1, sign, !own[0]?.note, arrows);
  pushUnits(ahead.sort(order), [...fixedSpots, ...own], sign, seed, arrows);
}

function pushUnits(
  ordered: readonly Unit[],
  initialPlaced: readonly Spot[],
  sign: 1 | -1,
  seed: readonly Spot[],
  arrows?: ArrowGaps,
): void {
  const placed = [...initialPlaced];
  const active = new Set(seed);
  for (const u of ordered) {
    if (u.spots.some((m) => [...active].some((a) => hitsAt(m, m.y, a, 1, sign, true, arrows)))) {
      const dy = groupShift(u.spots, placed, 1, sign, true, arrows);
      for (const m of u.spots) {
        m.y += dy;
        active.add(m);
      }
    }
    placed.push(...u.spots);
  }
}

const isAhead = (b: Rect, anchor: Rect, way: Way, sign: 1 | -1): boolean =>
  sign > 0
    ? start(b, way) > center(anchor, way) && end(b, way) > end(anchor, way)
    : end(b, way) < center(anchor, way) && start(b, way) < start(anchor, way);

function shiftSpots(
  own: readonly Spot[],
  fixed: readonly Spot[],
  way: Way,
  sign: 1 | -1,
  fullRow: boolean,
  arrows?: ArrowGaps,
): void {
  if (fixed.length === 0) {
    return;
  }
  const delta = groupShift(own, fixed, way, sign, fullRow, arrows);
  if (delta !== 0) {
    for (const a of own) {
      moveBy(a, way, delta);
    }
  }
}

function groupShift(
  group: readonly Spot[],
  placed: readonly Spot[],
  way: Way,
  sign: 1 | -1,
  fullRow: boolean,
  arrows?: ArrowGaps,
): number {
  let shift = 0;
  for (let pass = 0; pass <= placed.length; pass++) {
    let next = shift;
    for (const m of group) {
      const cur = start(m, way) + next;
      for (const p of placed) {
        if (hitsAt(m, cur, p, way, sign, fullRow, arrows)) {
          const g = pushGapAt(m, p, way, sign, arrows);
          const req =
            sign > 0
              ? end(p, way) + g - start(m, way)
              : start(p, way) - size(m, way) - g - start(m, way);
          next = sign > 0 ? Math.max(next, req) : Math.min(next, req);
        }
      }
    }
    if (next === shift) {
      return shift;
    }
    shift = next;
  }
  return shift;
}

function hitsAt(
  m: Spot,
  pos: number,
  b: Spot,
  way: Way,
  sign: 1 | -1,
  fullRow: boolean,
  arrows?: ArrowGaps,
): boolean {
  if (!fullRow || b.note) {
    const cross = other(way);
    const pg = clearGap(m, b)[cross];
    if (start(m, cross) >= end(b, cross) + pg || end(m, cross) + pg <= start(b, cross)) {
      return false;
    }
  }
  const ag =
    fullRow && (m.note !== undefined) !== (b.note !== undefined)
      ? 65
      : spotGap(m, b, way, sign, arrows);
  return pos < end(b, way) + ag && pos + size(m, way) + ag > start(b, way);
}
