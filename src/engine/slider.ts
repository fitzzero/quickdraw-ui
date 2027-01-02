// Which numbers the knob of a slider goes through, where it stands between them, and what one sees of that in flat colors. The browser's own
// element counts the same way (src/twin/slider.ts). So one sees the number that it says.
import type { Slide } from "#engine/flesh";
import { handsOf, isOff, isWrong, type Part, rectOf } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Shapes } from "#engine/shape";
import type { Full } from "#skin/skin";
import { SLIDE } from "#skin/slider";

/** From the first number to the last one, and how far it is from one to the next. */
export interface Range {
  readonly least: number;
  readonly most: number;
  readonly step: number;
}
const numberOr = (one: unknown, usual: number): number =>
  typeof one === "number" && Number.isFinite(one) ? one : usual;
/** A server can send anything. So whatever is no number counts as if nobody had said it. */
export function rangeOf(given: unknown): Range {
  const { least, most, step } = handsOf(given);
  const far = numberOr(step, 1);
  return { least: numberOr(least, 0), most: numberOr(most, 100), step: far > 0 ? far : 1 };
}
/** What a browser counts out of these can be wrong in the last digits, as with steps of 0.1. */
const TINY = 1e-9;
/**
 * How far the knob is from its left end, from 0 to 1. It stands at the nearest number that a step leads to. As long as it has none, nothing
 * comes back, and there is no knob.
 */
export function shareOf(given: unknown, value: unknown = handsOf(given).value): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return undefined;
  }
  const { least, most, step } = rangeOf(given);
  const long = most - least;
  const last = Math.floor(long / step + TINY);
  const steps = Math.min(last, Math.round((value - least) / step));
  // More digits than that, nobody can see.
  return long > 0 ? Math.round(Math.max(0, (steps * step) / long) * 1e5) / 1e5 : 0;
}

/**
 * Where one sees its line, the bar up to its knob, and that. The style sheets say the same (src/twin/slider.ts, src/flesh/css.ts). The edge
 * that says that something is wrong goes around the line, so one also sees it beside the bar.
 */
export function slideIn(part: Part, cell: Cell, share: number | undefined): Slide {
  const { x, y, wide, high } = rectOf(part, cell.at);
  const { padX } = cell.look;
  const { line: thin, knob: size } = SLIDE;
  const own = {
    x: x + padX,
    y: y + (high - thin) / 2,
    wide: Math.max(0, wide - padX * 2),
    high: thin,
  };
  const more = isBad(part, cell) ? (cell.slide?.wrong.line ?? 0) : 0;
  const line = {
    ...{ x: own.x - more, y: own.y - more },
    ...{ wide: own.wide + more * 2, high: own.high + more * 2 },
  };
  if (share === undefined) {
    return { line };
  }
  const long = Math.max(0, own.wide - size) * share + size / 2;
  return {
    ...{ line, bar: { ...own, wide: long } },
    knob: { x: own.x + long - size / 2, y: y + (high - size) / 2, wide: size, high: size },
  };
}
/** What nobody can use looks like that, whatever is wrong with it. */
const isBad = ({ given }: Part, cell: Cell): boolean =>
  isWrong(given[cell.at]) && !isOff(cell, given[cell.at]);
/** Puts them on the list. On a board, nobody draws more than flat colors, also when the look has them. */
export function putSlide(
  part: Part,
  cell: Cell,
  { line, bar, knob }: Slide,
  shapes: Shapes,
  isHeld = false,
): void {
  const { at, place, slide: look } = cell as Cell & { readonly slide: Full };
  const [isDead, isLost] = [isOff(cell, part.given[at]), isBad(part, cell)];
  const { fill, edge } = isDead ? look.off : isLost ? look.wrong : look;
  const own = isHeld && !isDead && !isLost ? look.pressed : fill;
  const thick = isLost ? look.wrong.line : look.line;
  shapes.box(line, { place, fill: own, edge, line: thick, round: line.high / 2 });
  if (bar && knob) {
    shapes.box(bar, { place, fill: isDead ? edge : look.on.fill, round: bar.high / 2 });
    shapes.box(knob, { place, fill: isDead || isLost ? edge : look.on.edge, round: knob.high / 2 });
  }
}
