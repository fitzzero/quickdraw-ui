// Where the bubbles stand: each beside its box, or on a phone all of them right above the bar, near the thumb.
import { numberOf, rectOf } from "#board/lay";
import { common, type Point, type Rect } from "#board/rect";
import { putIn, spotFor, thingsOn } from "#board/spot";
import { onBoard, onPane, type Pane, rectOnPane, type View } from "#board/view";
import type { Bubble } from "#web/board/bubble";
import { where } from "#web/board/commands";
import { NOWHERE, rectOn } from "#web/board/sheets";
import { EDGE, NARROW } from "#web/board/style";
import type { Surface } from "#web/board/surface";

/** So high is the name above a page, with the room below it. */
const TITLE = 26;

/** While the view is on its way, only the one counts to which it goes. */
const goalOf = ({ view, ahead = view, goal = ahead }: Surface): View => goal;

export class Stands {
  /** On a phone, they cover the window from here down. */
  low = 0;
  private readonly surface: Surface;
  /** Who else is here, and the button beside them. These lie over the board, and over the bubbles. */
  private readonly signs: readonly HTMLElement[];
  /** For what they have found their places. */
  private to: View | undefined;
  private pane: Pane | undefined;

  constructor(surface: Surface, signs: readonly HTMLElement[]) {
    [this.surface, this.signs] = [surface, signs];
  }
  /**
   * Brings each of them to its place. The first one is the nearest to the thumb. `isOther` says that something else
   * is there than before. While somebody types in one of them, a phone's keyboard covers the window below `seen`.
   */
  place(all: readonly Bubble[], typed: Bubble | undefined, seen: number, isOther: boolean): void {
    const { surface } = this;
    const { view, pane } = surface;
    const goal = goalOf(surface);
    const isStill = goal === this.to && pane === this.pane;
    if (pane !== this.pane) {
      all.forEach((one) => one.measure());
    }
    [this.to, this.pane] = [goal, pane];
    const isNarrow = pane.wide < NARROW;
    if (!isNarrow && (isOther || !isStill)) {
      this.settle(
        all.filter(({ hasBubble }) => hasBubble),
        typed,
        isStill,
      );
    }
    const bottom = Math.min(pane.high - pane.bottom, seen - EDGE);
    this.low = bottom;
    for (const one of all) {
      let [x, y] = onPane(view, pane, one.at ?? NOWHERE);
      if (isNarrow) {
        [x, y] = [EDGE, this.low - one.own.high];
        this.low = one.hasBubble ? y - EDGE : this.low;
      } else if (one === typed) {
        y = Math.min(y, bottom - one.own.high);
      }
      one.stand([x, y], where(surface, one.said.on));
    }
  }
  /** Finds a place for each. While the view stays the same, whoever has a free one keeps it. */
  private settle(all: readonly Bubble[], typed: Bubble | undefined, isStill: boolean): void {
    const { sheets, sentences, pane } = this.surface;
    const goal = goalOf(this.surface);
    const seen = (rect: Rect, from?: Point): Rect => rectOnPane(goal, pane, rect, from);
    // What is above that belongs to the app.
    const top = pane.top - TITLE - EDGE;
    const [wide, high] = [pane.wide - EDGE * 2 - (pane.right ?? 0), pane.high - pane.bottom - top];
    const room = { x: EDGE, y: top, wide, high };
    const pages: Rect[] = [];
    // From afar, a sentence is larger than it is.
    const things = sentences.from(goal.zoom).map(({ rect }) => seen(rect));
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
      const before = one.at && onPane(goal, pane, one.at);
      let at = before && putIn(one.own, room, before);
      // Nobody has to look for their own words. So that one only stays in the window.
      if (!at || one !== typed) {
        const others = all.flatMap((other) => {
          const [x, y] = onPane(goal, pane, other.at ?? NOWHERE);
          return other.at && other !== one ? [{ ...other.own, x, y }] : [];
        });
        const around = { room, pages, taken: [...things, ...others] };
        at = spotFor(one.own, this.boxOf(one, seen) ?? room, around, before, isStill);
      }
      one.at = onBoard(goal, pane, at);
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
