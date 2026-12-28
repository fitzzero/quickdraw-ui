// Screen order for lines with right-to-left words, numbers, and mirrored brackets.
import type { PlacedUnit } from "#web/letters/units";

export const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

const DIGIT = /^\d$/;
const LETTER = /^\p{L}/u;
const NUM_JOIN = /^[.,:/]$/;
const MIRROR: Readonly<Record<string, string>> = {
  "(": ")",
  ")": "(",
  "[": "]",
  "]": "[",
  "«": "»",
  "»": "«",
};

export function isRtlText(text: string): boolean {
  const at = text.search(RTL);
  if (at < 0) {
    return false;
  }
  return text.search(/\p{L}/u) === at || !/[A-Za-z]/.test(text.slice(0, at));
}

export function visualOrder(units: readonly PlacedUnit[], isRtl: boolean): PlacedUnit[] {
  const types = units.map(bidiTypeOf);
  promoteNumberSeparators(units, types);
  const levels = initialBidiLevels(types, isRtl);
  resolveWeakLevels(types, levels, isRtl);
  const copied = units.map((unit, at) => {
    const mirrored = ((levels[at] ?? 0) & 1) === 1 ? MIRROR[unit.text] : undefined;
    return mirrored ? { ...unit, text: mirrored } : unit;
  });
  const order = copied.map((_, at) => at);
  for (let level = 2; level > 0; level--) {
    reverseRunsAtLevel(order, levels, level);
  }
  return order.map((at) => copied[at] as PlacedUnit);
}

function bidiTypeOf(unit: PlacedUnit): "R" | "N" | "L" | "S" {
  if (RTL.test(unit.text) && unit.kind === 1) {
    return "R";
  }
  if (DIGIT.test(unit.text)) {
    return "N";
  }
  return LETTER.test(unit.text) ? "L" : "S";
}

function promoteNumberSeparators(units: readonly PlacedUnit[], types: string[]): void {
  for (let at = 1; at < units.length - 1; at++) {
    if (
      types[at] === "S" &&
      types[at - 1] === "N" &&
      types[at + 1] === "N" &&
      NUM_JOIN.test(units[at]?.text ?? "")
    ) {
      types[at] = "N";
    }
  }
}

function initialBidiLevels(types: readonly string[], isRtl: boolean): number[] {
  const levels = Array.from<number>({ length: types.length }).fill(-1);
  let strong = isRtl ? "R" : "L";
  const lLevel = isRtl ? 2 : 0;
  for (let at = 0; at < types.length; at++) {
    const kind = types[at];
    if (kind === "R" || kind === "L") {
      strong = kind;
    }
    if (kind === "L") {
      levels[at] = lLevel;
    } else if (kind === "R") {
      levels[at] = 1;
    } else if (kind === "N") {
      levels[at] = strong === "R" || isRtl ? 2 : 0;
    }
  }
  return levels;
}

function resolveWeakLevels(types: readonly string[], levels: number[], isRtl: boolean): void {
  const count = types.length;
  const base = isRtl ? 1 : 0;
  const edge = isRtl ? "R" : "L";
  for (let at = 0; at < count; at++) {
    if ((levels[at] ?? 0) >= 0) {
      continue;
    }
    let end = at;
    while (end < count && (levels[end] ?? 0) < 0) {
      end++;
    }
    const before = at > 0 ? sideLetter(types[at - 1]) : edge;
    const after = end < count ? sideLetter(types[end]) : edge;
    const resolved = before === after ? levelForSide(before, isRtl) : base;
    levels.fill(resolved, at, end);
    at = end - 1;
  }
}

const sideLetter = (kind: string | undefined): "L" | "R" => (kind === "L" ? "L" : "R");
const levelForSide = (side: "L" | "R", isRtl: boolean): number =>
  side === "R" ? 1 : isRtl ? 2 : 0;

function reverseRunsAtLevel(order: number[], levels: readonly number[], level: number): void {
  for (let at = 0; at < order.length; at++) {
    if ((levels[order[at] ?? 0] ?? 0) < level) {
      continue;
    }
    let end = at;
    while (end < order.length && (levels[order[end] ?? 0] ?? 0) >= level) {
      end++;
    }
    const reversed = order.slice(at, end).reverse();
    for (let offset = 0; offset < reversed.length; offset++) {
      order[at + offset] = reversed[offset] as number;
    }
    at = end;
  }
}
