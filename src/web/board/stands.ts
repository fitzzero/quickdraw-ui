// Where the bubbles stand: each beside its box, or on a phone all of them right above the bar, near the thumb. From the side,
// that's beside the box as one sees it from there.
import { end, type Point, type Rect } from "#board/rect";
import { putIn, spotFor } from "#board/spot";
import type { Pane, View } from "#board/view";
import type { Bubble } from "#web/board/bubble";
import { levelBeside } from "#web/board/lifted";
import { Pan } from "#web/board/pan";
import { EDGE, NARROW } from "#web/board/style";
import type { Surface } from "#web/board/surface";
import { takenIn, TITLE } from "#web/board/taken";
import { boxSeen, homeSeen } from "#web/board/where-seen";

/** So long after the last step of the wheel the view rests. */
const REST = 140;

export class Stands {
  /** On a phone, they cover the window from here down. */
  low = 0;
  private readonly surface: Surface;
  /** Who else is here, and the button beside them. These lie over the board, and over the bubbles. */
  private readonly signs: readonly HTMLElement[];
  private readonly onRest: () => void;
  /** For what they have found their places. */
  private to: View | undefined;
  private pane: Pane | undefined;
  private turn: Surface["angle"]["at"] | undefined;
  private measured: Pane | undefined;
  private seen: View | undefined;
  private timer = 0;

  constructor(surface: Surface, signs: readonly HTMLElement[], onRest: () => void) {
    [this.surface, this.signs, this.onRest] = [surface, signs, onRest];
  }
  close(): void {
    clearTimeout(this.timer);
  }
  private room(pane: Pane): Rect {
    // What is above that belongs to the app.
    const top = pane.top - TITLE - EDGE;
    const [wide, high] = [pane.wide - EDGE * 2 - (pane.right ?? 0), pane.high - pane.bottom - top];
    return { x: EDGE, y: top, wide, high };
  }
  /**
   * Brings each of them to its place. The first one is the nearest to the thumb. `isOther` says that something else
   * is there than before. While somebody types in one of them, a phone's keyboard covers the window below `seen`.
   */
  place(all: readonly Bubble[], typed: Bubble | undefined, seen: number, isOther: boolean): void {
    const { surface } = this;
    const { view, pane, angle } = surface;
    if (pane !== this.measured) {
      this.measured = pane;
      all.forEach((one) => one.measure());
    }
    const isMoving = this.checkMotion(view);
    const { isStill } = this;
    const isNarrow = pane.wide < NARROW;
    if (!isNarrow && !isMoving && (isOther || !isStill)) {
      [this.to, this.pane, this.turn] = [view, pane, angle.at];
      this.settle(
        all.filter(({ hasBubble }) => hasBubble),
        typed,
        isStill,
      );
    }
    const room = this.room(pane);
    const bottom = Math.min(pane.high - pane.bottom, seen - EDGE);
    this.low = bottom;
    for (const one of all) {
      const box = boxSeen(surface, one.said.on);
      if (!one.at && one.hasBubble && !isNarrow) {
        this.put(one, putIn(one.own, room, besideOf(box?.rect, room)));
      }
      let [x, y] = this.seenAt(one) ?? [0, 0];
      if (isNarrow) {
        [x, y] = [EDGE, this.low - one.own.high];
        this.low -= +one.hasBubble * (one.own.high + EDGE);
      } else {
        [x, y] = putIn(one.own, room, [x, y]);
        y = one === typed ? Math.min(y, bottom - one.own.high) : y;
      }
      one.stand([x, y], box);
    }
  }
  /** Whether nobody has moved or turned the board since they have found their places. */
  private get isStill(): boolean {
    const { view, pane, angle } = this.surface;
    return view === this.to && pane === this.pane && angle.at === this.turn;
  }
  /** Where in the window one sees the place that a bubble has found. It turns along with the board, beside its box. */
  private seenAt({ at, said }: Bubble): Point | undefined {
    const { surface } = this;
    return at && surface.seen(at, levelBeside(surface, said.on));
  }
  private put(one: Bubble, at: Point): void {
    const { surface } = this;
    one.at = surface.pointAt(at, levelBeside(surface, one.said.on));
  }
  private checkMotion(view: View): boolean {
    const { surface } = this;
    if (surface.isPushed && view !== this.seen) {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        surface.isPushed = false;
        this.onRest();
      }, REST);
    }
    this.seen = view;
    const { isPushed, act, goal, ahead, angle } = surface;
    const isBusy = isPushed || act instanceof Pan || (goal ?? ahead) !== undefined;
    if (!isBusy) {
      clearTimeout(this.timer);
    }
    return isBusy || !angle.isAtRest;
  }
  /** Finds a place for each. While the view stays the same, whoever has a free one keeps it. */
  private settle(all: readonly Bubble[], typed: Bubble | undefined, isStill: boolean): void {
    const { surface } = this;
    const room = this.room(surface.pane);
    const { pages, things } = takenIn(surface, room, this.signs);
    for (const one of all) {
      const before = this.seenAt(one);
      let at = before && putIn(one.own, room, before);
      // Nobody has to look for their own words. So that one only stays in the window.
      if (!at || one !== typed) {
        const others = all.flatMap((other) => {
          const [x, y] = this.seenAt(other) ?? [];
          return x === undefined || y === undefined || other === one
            ? []
            : [{ ...other.own, x, y }];
        });
        const around = { room, pages, taken: [...things, ...others] };
        at = spotFor(one.own, homeSeen(surface, one.said.on) ?? room, around, before, isStill);
      }
      this.put(one, at);
    }
  }
}
/** Right beside its box, or in the upper corner when one doesn't see that. */
const besideOf = (box: Rect | undefined, room: Rect): Point =>
  box ? [end(box, 0) + EDGE, box.y] : [room.x, room.y];
