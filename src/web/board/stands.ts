// Where the bubbles stand: each beside its box, or on a phone all of them right above the bar, near the thumb.
import { numberOf, rectOf } from "#board/lay";
import { common, end, type Point, type Rect } from "#board/rect";
import { putIn, spotFor, thingsOn } from "#board/spot";
import { onBoard, onPane, type Pane, rectOnPane, type View } from "#board/view";
import type { Bubble } from "#web/board/bubble";
import { where } from "#web/board/commands";
import { Pan } from "#web/board/pan";
import { NOWHERE, rectOn } from "#web/board/sheets";
import { EDGE, NARROW } from "#web/board/style";
import type { Surface } from "#web/board/surface";

/** So high is the name above a page, with the room below it. */
const TITLE = 26;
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
    const { view, pane } = surface;
    if (pane !== this.measured) {
      this.measured = pane;
      all.forEach((one) => one.measure());
    }
    const isMoving = this.checkMotion(view);
    const isStill = view === this.to && pane === this.pane;
    const isNarrow = pane.wide < NARROW;
    if (!isNarrow && !isMoving && (isOther || !isStill)) {
      [this.to, this.pane] = [view, pane];
      this.settle(
        all.filter(({ hasBubble }) => hasBubble),
        typed,
        isStill,
      );
    }
    this.low = Math.min(pane.high - pane.bottom, seen - EDGE);
    this.standAll(all, typed, this.room(pane), isNarrow);
  }
  private checkMotion(view: View): boolean {
    const { surface } = this;
    if (surface.isPushed && view !== this.seen) {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        this.timer = 0;
        surface.isPushed = false;
        this.onRest();
      }, REST);
    }
    this.seen = view;
    const isMoving =
      surface.isPushed ||
      surface.act instanceof Pan ||
      surface.goal !== undefined ||
      surface.ahead !== undefined;
    if (!isMoving) {
      clearTimeout(this.timer);
      this.timer = 0;
    }
    return isMoving;
  }
  private standAll(
    all: readonly Bubble[],
    typed: Bubble | undefined,
    room: Rect,
    isNarrow: boolean,
  ): void {
    const { surface } = this;
    const { view, pane } = surface;
    const bottom = this.low;
    for (const one of all) {
      const box = where(surface, one.said.on);
      if (!one.at && one.hasBubble && !isNarrow) {
        const seed: Point = box ? [end(box, 0) + EDGE, box.y] : [room.x, room.y];
        one.at = onBoard(view, pane, putIn(one.own, room, seed));
      }
      let [x, y] = onPane(view, pane, one.at ?? NOWHERE);
      if (isNarrow) {
        [x, y] = [EDGE, this.low - one.own.high];
        this.low = one.hasBubble ? y - EDGE : this.low;
      } else {
        [x, y] = putIn(one.own, room, [x, y]);
        y = one === typed ? Math.min(y, bottom - one.own.high) : y;
      }
      one.stand([x, y], box);
    }
  }
  /** Finds a place for each. While the view stays the same, whoever has a free one keeps it. */
  private settle(all: readonly Bubble[], typed: Bubble | undefined, isStill: boolean): void {
    const { sheets, sentences, pane, view } = this.surface;
    const seen = (rect: Rect, from?: Point): Rect => rectOnPane(view, pane, rect, from);
    const room = this.room(pane);
    const pages: Rect[] = [];
    // From afar, a sentence is larger than it is.
    const things = sentences.from(view.zoom).map(({ rect }) => seen(rect));
    for (const { offsetLeft: x, offsetTop: y, offsetWidth, offsetHeight } of this.signs) {
      things.push(...(offsetWidth > 0 ? [{ x, y, wide: offsetWidth, high: offsetHeight }] : []));
    }
    for (const sheet of sheets.all) {
      const own = seen(rectOn(sheet));
      const page = { ...own, y: own.y - TITLE, high: own.high + TITLE };
      if (common(page, room) > 0) {
        pages.push(page);
        things.push({ ...page, high: TITLE });
        things.push(...thingsOn(sheet.laid).map((one) => seen(one, sheet.place)));
      }
    }
    for (const one of all) {
      const before = one.at && onPane(view, pane, one.at);
      let at = before && putIn(one.own, room, before);
      // Nobody has to look for their own words. So that one only stays in the window.
      if (!at || one !== typed) {
        const others = all.flatMap((other) => {
          const [x, y] = onPane(view, pane, other.at ?? NOWHERE);
          return other.at && other !== one ? [{ ...other.own, x, y }] : [];
        });
        const around = { room, pages, taken: [...things, ...others] };
        at = spotFor(one.own, this.boxOf(one, seen) ?? room, around, before, isStill);
      }
      one.at = onBoard(view, pane, at);
    }
  }
  /** Where its box is in the window. When that lies on top and is hidden, it's where the page is. */
  private boxOf({ said }: Bubble, seen: (rect: Rect, from: Point) => Rect): Rect | undefined {
    const sheet = this.surface.sheetNamed(said.on.split(".")[0]);
    if (!sheet) {
      return undefined;
    }
    const { page, part } = sheet.laid;
    const at = numberOf(page, said.on);
    return seen(rectOf(part, part.isThere[at] ? at : 0), sheet.place);
  }
}
