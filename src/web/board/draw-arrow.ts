// A hand pulls an arrow out of a box or a page, and what is below the hand shows that it would land there. With
// the keyboard it goes from box to box.
import { pathOf } from "#board/lay";
import {
  between,
  center,
  end,
  holds,
  meet,
  other,
  type Point,
  type Rect,
  size,
  start,
  type Way,
} from "#board/rect";
import { route } from "#board/route";
import { arrowAt, arrowName } from "#bones/address";
import type { Act } from "#web/board/act";
import { BESIDE } from "#web/board/aim";
import { drawArrow } from "#web/board/mark-arrows";
import type { Over } from "#web/board/over";
import { rectOn, seenOn, seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** Asks what a new arrow does. */
export type Ask = (name: string, isNew: boolean) => void;
const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];

export class DrawArrow implements Act {
  readonly cursor = "crosshair";
  readonly ghosts = [];
  private readonly surface: Surface;
  private readonly from: string;
  private readonly ask: Ask;
  /** The box below the hand. With the keyboard there is no hand. */
  private readonly find: (() => string | undefined) | undefined;
  private to: string | undefined;
  private at: Point | undefined;

  constructor(surface: Surface, from: string, ask: Ask, find?: DrawArrow["find"]) {
    [this.surface, this.from, this.ask, this.find] = [surface, from, ask, find];
  }
  move(at: Point): void {
    [this.at, this.to] = [at, this.find?.()];
  }
  /** Says whether the key was one for this. */
  key(key: string): boolean {
    const { surface, to = this.from } = this;
    const k = KEYS.indexOf(key);
    if (k >= 0) {
      this.to = nextTo(surface, to, k < 2 ? 0 : 1, k % 2 === 1);
      surface.reveal(seenRect(surface, this.to.split(".")[0] ?? "") as Rect);
    } else if (key === "Enter") {
      surface.act = undefined;
      this.end();
    }
    surface.ears.wake();
    return k >= 0 || key === "Enter";
  }
  end(): void {
    const { surface, from, to = from, ask } = this;
    const arrow = { from, to, does: "" };
    const name = arrowName(arrow);
    const isNew = !arrowAt(surface.copy.shown, name);
    if (to !== from && (!isNew || surface.make([{ do: "connect", arrow }]))) {
      surface.note(name);
      if (isNew) {
        ask(name, true);
      }
    }
  }
  show(over: Over): void {
    const { surface, from, to = from, at } = this;
    const [first, last] = [seenRect(surface, from), seenRect(surface, to)];
    if (first && last) {
      const goal = at ? { x: at[0], y: at[1], wide: 0, high: 0 } : last;
      if (goal !== last || to !== from) {
        drawArrow(over, route({ from: first, to: goal, others: surface.sheets.all.map(rectOn) }));
      }
      over.box(last, { edge: over.tint.hand, line: 2, out: 3 });
    }
  }
}
/** The nearest box in this direction, whichever page it's on. What is in a box comes after the box itself. */
function nextTo(surface: Surface, path: string, way: Way, isEnd: boolean): string {
  const here = seenRect(surface, path);
  let [best, least] = [path, Number.POSITIVE_INFINITY];
  for (const sheet of here ? surface.sheets.all : []) {
    for (const { cell, rect } of seenOn(sheet)) {
      const [one, two] = isEnd ? [here as Rect, rect] : [rect, here as Rect];
      const far = isEnd ? start(two, way) - start(one, way) : end(two, way) - end(one, way);
      const cost = far + 2 * Math.abs(center(one, other(way)) - center(two, other(way)));
      if (far > 1 && cost < least) {
        [best, least] = [pathOf(sheet.glide.goal.page, cell.at), cost];
      }
    }
  }
  return best;
}
/**
 * The pages where somebody begins and ends who pulls on the empty board, if those are two. A line that goes right
 * across a page is no arrow. And one that isn't straight has to end in a page: beside it, it's a new page.
 */
export function pagesOf(
  { sheets, view }: Surface,
  from: Point,
  to: Point,
  isLine: boolean,
): readonly [string, string] | undefined {
  const drawn = between(from, to);
  const way = drawn.wide > drawn.high ? 0 : 1;
  const isAcross = (rect: Rect): boolean =>
    meet(drawn, rect, way) === size(rect, way) &&
    Math.abs(center(drawn, other(way)) - center(rect, other(way))) < size(rect, other(way)) / 2;
  const pages = sheets.all.map((sheet) => ({ name: sheet.name, rect: rectOn(sheet) }));
  const near = BESIDE / view.zoom;
  const goal =
    pages.find(({ rect }) => holds(rect, to)) ??
    (isLine ? pages.find(({ rect }) => holds(rect, to, near)) : undefined);
  const home = pages.find((page) => page !== goal && holds(page.rect, from, near));
  return home && goal && !pages.some(({ rect }) => isAcross(rect))
    ? [home.name, goal.name]
    : undefined;
}
