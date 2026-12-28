// A hand pulls an arrow out of a box or a page, and what is below the hand shows that it would land there. With
// the keyboard it goes from box to box.
import { pathOf } from "#board/lay";
import { between, center, end, other, type Point, type Rect, start, type Way } from "#board/rect";
import { route } from "#board/route";
import { arrowAt, arrowName } from "#bones/address";
import type { Act, Follow, Tells } from "#web/board/act";
import { drawArrow } from "#web/board/arrow-lines";
import type { Over } from "#web/board/over";
import { rectOn, seenOn, seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** Hears which arrow it is now. When there was one like it already, it's that one. */
export type Drawn = (name: string, isNew: boolean) => void;
const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter"];

export class DrawArrow implements Act {
  readonly cursor = "crosshair";
  readonly ghosts = [];
  private readonly surface: Surface;
  private from: string;
  private readonly onDrawn: Drawn;
  /** The box below the hand. With the keyboard there is no hand. */
  private readonly find: (() => string | undefined) | undefined;
  private to: string | undefined;
  private at: Point | undefined;

  constructor(surface: Surface, from: string, onDrawn: Drawn, find?: DrawArrow["find"]) {
    [this.surface, this.from, this.onDrawn, this.find] = [surface, from, onDrawn, find];
  }
  move(at: Point): void {
    [this.at, this.to] = [at, this.find?.()];
  }
  /** Says whether the key was one for this. */
  key(key: string): boolean {
    const { surface, to = this.from } = this;
    const k = KEYS.indexOf(key);
    if (key === "Enter") {
      surface.act = undefined;
      this.end();
    } else if (k >= 0) {
      this.to = nextTo(surface, to, k < 2 ? 0 : 1, k % 2 === 1);
      const page = surface.sheetNamed(this.to.split(".")[0]);
      if (page) {
        surface.reveal(rectOn(page));
      }
    }
    surface.ears.wake();
    return k >= 0;
  }
  follow(to: Follow): void {
    [this.from, this.to] = [to(this.from), this.to && to(this.to)];
  }
  end(): void {
    const { surface, from, to = from, onDrawn } = this;
    const gone = [from, to].find((path) => !surface.has(path));
    if (gone !== undefined) {
      surface.lose(gone);
      return;
    }
    const arrow = { from, to, does: "" };
    const name = arrowName(arrow);
    const isNew = !arrowAt(surface.copy.shown, name);
    if (to !== from && (!isNew || surface.make([{ do: "connect", arrow }]))) {
      surface.note(name);
      onDrawn(name, isNew);
    }
  }
  get tells(): Tells {
    return { does: "draws", box: this.from };
  }
  show(over: Over): void {
    const { surface, from, to = from, at } = this;
    const [first, last] = [seenRect(surface, from), seenRect(surface, to)];
    if (first && last) {
      // With the keyboard it begins as one from the box to itself, so one sees that there is one.
      const goal = at ? between(at, at) : last;
      drawArrow(over, route({ from: first, to: goal, others: surface.sheets.all.map(rectOn) }));
      over.box(last, { edge: over.tint.hand, line: 2, out: 3 });
    }
  }
}
/** The nearest box in this direction, whichever page it's on. What is in a box comes after the box itself. */
function nextTo(surface: Surface, path: string, way: Way, isEnd: boolean): string {
  const here = seenRect(surface, path);
  if (!here) {
    return path;
  }
  const along = (rect: Rect): number => (isEnd ? start(rect, way) : -end(rect, way));
  const beside = (rect: Rect): number => center(rect, other(way));
  let [best, least] = [path, Number.POSITIVE_INFINITY];
  for (const sheet of surface.sheets.all) {
    for (const { cell, rect } of seenOn(sheet)) {
      const far = along(rect) - along(here);
      const cost = far + 2 * Math.abs(beside(rect) - beside(here));
      if (far > 1 && cost < least) {
        [best, least] = [pathOf(sheet.glide.goal.page, cell.at), cost];
      }
    }
  }
  return best;
}
