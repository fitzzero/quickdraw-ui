// Where a hand pulls an arrow out of: the dot beside what is selected, or simply the board right beside a page.
import { between, center, other, type Point, type Rect, shareAcross, size } from "#board/rect";
import type { Act, Follow, Ghost, Tells } from "#web/board/act";
import { BESIDE } from "#web/board/aim";
import { type Ask, DrawArrow } from "#web/board/draw-arrow";
import { DrawBox, isLine } from "#web/board/draw-box";
import { DrawPage } from "#web/board/draw-page";
import type { Over } from "#web/board/over";
import type { Press } from "#web/board/press";
import { rectOn } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** `find` says which box is below the hand. */
export const outOfDot = (surface: Surface, ask: Ask, find: () => string | undefined): Act =>
  new DrawArrow(surface, surface.picked ?? "", ask, find);

/** Whoever draws beside a page may get to another one, and then that's an arrow. */
export function orArrow(act: Act, { at, reach }: Press, surface: Surface, ask: Ask): Act {
  const from = surface.pointAt(at);
  const isNew = act instanceof DrawPage;
  // Right below a service, a hand draws its next box, and only a line is an arrow.
  const isNext = act instanceof DrawBox && !surface.sheetAt(from);
  const arrowTo = (to: Point): Act | undefined => {
    const { zoom } = surface.view;
    const isStraight = isLine(between(from, to), reach.slack / zoom, zoom);
    return isNew || isStraight ? arrowOf(surface, from, to, isStraight, ask) : undefined;
  };
  return isNew || isNext ? new OrArrow(act, arrowTo) : act;
}
/** While the hand is at another page, it's an arrow, and anywhere else it's what it was before. */
class OrArrow implements Act {
  readonly cursor = "crosshair";
  private readonly before: Act;
  private readonly arrowTo: (to: Point) => Act | undefined;
  private now: Act;

  constructor(before: Act, arrowTo: OrArrow["arrowTo"]) {
    [this.before, this.arrowTo, this.now] = [before, arrowTo, before];
  }
  get ghosts(): readonly Ghost[] {
    return this.now.ghosts;
  }
  get isBusy(): boolean {
    return this.now.isBusy === true;
  }
  get tells(): Tells | undefined {
    return this.now.tells;
  }
  move(at: Point): void {
    this.now = this.arrowTo(at) ?? this.before;
    this.now.move(at);
  }
  follow(to: Follow): void {
    for (const act of new Set([this.now, this.before])) {
      act.follow?.(to);
    }
  }
  end(): void {
    this.now.end();
  }
  show(over: Over): void {
    this.now.show(over);
  }
}
/**
 * The arrow from the page where a pull begins to the one where it ends. A line that goes right across a page is
 * none. And a pull that isn't straight has to end in a page: beside it, that's a new page.
 */
function arrowOf(
  surface: Surface,
  from: Point,
  to: Point,
  isStraight: boolean,
  ask: Ask,
): Act | undefined {
  const near = BESIDE / surface.view.zoom;
  const [home, goal] = [surface.sheetAt(from, near), surface.sheetAt(to, isStraight ? near : 0)];
  const drawn = between(from, to);
  const way = drawn.wide > drawn.high ? 0 : 1;
  const across = other(way);
  // Nobody hits both edges exactly.
  const isCrossed = (rect: Rect): boolean =>
    shareAcross(rect, drawn, way) > 0.9 &&
    Math.abs(center(drawn, across) - center(rect, across)) < size(rect, across) / 2;
  const isArrow = home && goal && home !== goal && !surface.sheets.all.map(rectOn).some(isCrossed);
  return isArrow ? new DrawArrow(surface, home.name, ask, () => goal.name) : undefined;
}
