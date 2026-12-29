// The room for a page that somebody tries, and its way there. On a phone it's the whole window. On a desk the page stands in
// the middle, as big as somebody has drawn it. A page for a desk only fits on a phone when all of it gets smaller.
import { leastOf } from "#bones/place";
import type { Box } from "#bones/tree";
import type { TryPlace } from "#web/try";

/** A window that isn't as wide as this is a phone. So is one that isn't as high, when a finger is on it: it lies on its side. */
const [NARROW, LOW] = [640, 500];
/** No page for a phone is wider. */
const SLIM = 500;
/** With less than this share of its width, the boxes of a page would push each other away. */
const LEAST = 0.6;
/** So long it takes from the board to the window, or back. */
const LONG = 250;
const EASE = "cubic-bezier(0.3, 0, 0.1, 1)";

export class Frame {
  /** What the page is in, with an edge around it where it doesn't fill the window. */
  readonly element = document.createElement("div");
  /** The page itself. The player gets this one. */
  readonly page = document.createElement("div");
  /** What lies behind it, instead of the board. */
  readonly ground = document.createElement("div");
  /** Where nothing of the phone or of the app lies over the window. */
  readonly room = document.createElement("div");
  private readonly coarse = matchMedia("(pointer: coarse)");
  /** How large somebody has drawn the page. */
  private least: ReturnType<typeof leastOf> = { wide: 0, high: 0 };
  /** The page is so much higher than somebody has drawn it, because there is more in it. */
  private more = 0;
  private for = "";
  /** How it gets to the window right now. */
  private ways: readonly Animation[] = [];

  constructor() {
    [this.element.className, this.ground.className, this.room.className] = [
      ...["frame", "ground", "room"],
    ] as [string, string, string];
    this.element.append(this.page);
    this.room.append(this.element);
  }
  /** This is the page now. As long as it's the same one in the same window, it keeps the height that it has got. */
  hold(box: Box, least = leastOf(box)): void {
    this.least = least;
    const { clientWidth, clientHeight } = this.room;
    const now = `${box.name} ${least.wide} ${least.high} ${clientWidth} ${clientHeight}`;
    if (now !== this.for) {
      [this.for, this.more] = [now, 0];
    }
    this.place();
  }
  /** Gives it so much more room below, as far as there is any. Says whether there was. */
  grow(by: number): boolean {
    const { high } = this.size;
    this.more += by;
    this.place();
    return this.size.high > high;
  }
  /** How big the page is, how much smaller one sees it, and whether it fills the window. */
  private get size(): {
    readonly wide: number;
    readonly high: number;
    readonly scale: number;
    readonly isWhole: boolean;
  } {
    const { room, coarse, least, more } = this;
    const { clientWidth, clientHeight } = room;
    const { wide, high } = least;
    const isPhone = clientWidth < NARROW || (coarse.matches && clientHeight < LOW);
    if (isPhone && wide <= SLIM) {
      return { wide: clientWidth, high: clientHeight, scale: 1, isWhole: true };
    }
    const scale = clientWidth < wide * LEAST ? clientWidth / wide : 1;
    const [across, down] = [clientWidth / scale, clientHeight / scale];
    const isWhole = wide >= across && high >= down;
    return {
      ...{ wide: Math.min(wide, across), high: Math.min(high + more, down) },
      ...{ scale, isWhole },
    };
  }
  private place(): void {
    const { element, page, room, ground } = this;
    const { wide, high, scale, isWhole } = this.size;
    const [across, down] = [wide * scale, high * scale];
    const [left, top] = [(room.clientWidth - across) / 2, (room.clientHeight - down) / 2];
    // On whole pixels, or every line would be blurred.
    Object.assign(element.style, {
      ...{ left: `${Math.floor(left)}px`, top: `${Math.floor(top)}px` },
      ...{ width: `${across}px`, height: `${down}px` },
    });
    for (const one of [element, ground]) {
      one.classList.toggle("whole", isWhole);
    }
    Object.assign(page.style, {
      ...{ width: `${wide}px`, height: `${high}px` },
      transform: scale === 1 ? "" : `scale(${scale})`,
    });
  }

  /**
   * The page grows out of this place in the window, or goes back there. Whoever wants no motion gets it at once. On its way,
   * nobody presses anything in it.
   */
  async move(place: TryPlace | undefined, isBack = false): Promise<void> {
    const { element, ground, ways } = this;
    if (isBack && ways.length > 0) {
      // It's still on its way to the window. So it turns round.
      for (const way of ways) {
        way.reverse();
      }
    } else {
      const there = this.isCalm ? undefined : this.wayTo(place);
      if (there === undefined) {
        return;
      }
      const timing: KeyframeAnimationOptions = {
        ...{ duration: LONG, easing: EASE, fill: "both" },
        direction: isBack ? "reverse" : "normal",
      };
      this.ways = [
        element.animate([{ transform: there }, { transform: "none" }], timing),
        ground.animate([{ opacity: 0 }, { opacity: 1 }], timing),
      ];
    }
    element.style.pointerEvents = "none";
    await Promise.allSettled(this.ways.map(({ finished }) => finished));
    if (!isBack) {
      for (const way of this.ways) {
        way.cancel();
      }
      element.style.pointerEvents = "";
      this.ways = [];
    }
  }
  private get isCalm(): boolean {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  /** From the side it lies on the board as all pages do, and turns to whoever looks while it grows. */
  private wayTo(place: TryPlace | undefined): string | undefined {
    const own = this.element.getBoundingClientRect();
    const { left, top } = this.ground.getBoundingClientRect();
    return (
      place &&
      [
        ...[`translate(${left - own.left}px, ${top - own.top}px)`, place.turned ?? ""],
        ...[`translate(${place.x}px, ${place.y}px)`, `scale(${place.wide / (own.width || 1)})`],
      ].join(" ")
    );
  }
}
