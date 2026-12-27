// Pushes obstacles along one direction in one pass so nothing lies on anything else and untouched
// rows move up or down as one unit together with their headings and nearby remarks.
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
import { clusterRows, type Spot } from "#board/rows";
import { PAGE_GAP, WORDS_GAP } from "#board/view";

export const [BESIDE, BELOW, WORD_X, WORD_Y] = [90, 130, 64, 48];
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

export const hitGap = (a: Spot, b: Spot): Point =>
  a.note && b.note ? NOTE_STEP : a.note || b.note ? [WORD_X, WORD_Y] : [BESIDE, BELOW];

const pushGap = (a: Spot, b: Spot): Point =>
  a.note && b.note ? NOTE_STEP : a.note || b.note ? WORD_PUSH : [BESIDE, BELOW];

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

/** Pushes along one direction in one pass, moving untouched rows vertically as a single unit. */
export function settle(
  spots: readonly Spot[],
  [way, sign]: Axis,
  own: readonly Spot[],
  anchor?: Rect,
  target?: Spot,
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
    const moved = settleAcross(band, sign, own, anchor);
    settleDownOrUp(above, band, -1, undefined, moved);
    settleDownOrUp(below, [...band, ...above.flatMap((u) => u.spots)], 1, undefined, moved);
    return;
  }
  const splitFor: SplitFor | undefined = anchor && target ? [way, sign, anchor, target] : undefined;
  settleDownOrUp(unitsOf(rest, splitFor), own, sign, anchor, own);
}

function settleAcross(
  spots: readonly Spot[],
  sign: 1 | -1,
  own: readonly Spot[],
  anchor: Rect,
): readonly Spot[] {
  const pin = new Set(own);
  const order = (a: Rect, b: Rect): number => (sign > 0 ? a.x - b.x : end(b, 0) - end(a, 0));
  const rest = spots.filter((s) => !pin.has(s));
  const ahead = rest.filter((b) => isAhead(b, anchor, 0, sign));
  const fixed = rest.filter((b) => !isAhead(b, anchor, 0, sign));
  shiftSpots(own, fixed.sort(order), 0, sign, false);
  const placed = [...fixed, ...own];
  const active = new Set(own);
  for (const b of ahead.sort(order)) {
    if ([...active].some((a) => hitsAt(b, b.x, a, 0, false))) {
      b.x += groupShift([b], placed, 0, sign, false);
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
): void {
  const order = (a: Unit, b: Unit): number =>
    sign > 0 ? a.span.y - b.span.y : end(b.span, 1) - end(a.span, 1);
  const ahead = anchor ? units.filter((u) => isAhead(u.box, anchor, 1, sign)) : [...units];
  const fixed = anchor ? units.filter((u) => !isAhead(u.box, anchor, 1, sign)) : [];
  const fixedSpots = fixed.sort(order).flatMap((u) => u.spots);
  shiftSpots(own, fixedSpots, 1, sign, !own[0]?.note);
  const placed = [...fixedSpots, ...own];
  const active = new Set(seed);
  for (const u of ahead.sort(order)) {
    if (u.spots.some((m) => [...active].some((a) => hitsAt(m, m.y, a, 1, true)))) {
      const dy = groupShift(u.spots, placed, 1, sign, true);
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
): void {
  if (fixed.length === 0) {
    return;
  }
  const delta = groupShift(own, fixed, way, sign, fullRow);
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
): number {
  let shift = 0;
  for (let pass = 0; pass <= placed.length; pass++) {
    let next = shift;
    for (const m of group) {
      const cur = start(m, way) + next;
      for (const p of placed) {
        if (hitsAt(m, cur, p, way, fullRow)) {
          const g = pushGap(m, p)[way];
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

function hitsAt(m: Spot, pos: number, b: Spot, way: Way, fullRow: boolean): boolean {
  if (!fullRow || b.note) {
    const cross = other(way);
    const pg = clearGap(m, b)[cross];
    if (start(m, cross) >= end(b, cross) + pg || end(m, cross) + pg <= start(b, cross)) {
      return false;
    }
  }
  const ag = fullRow && (m.note !== undefined) !== (b.note !== undefined) ? 65 : hitGap(m, b)[way];
  return pos < end(b, way) + ag && pos + size(m, way) + ag > start(b, way);
}
