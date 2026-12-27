// One pull of a page, from the moment when the hand goes down until it lets go: where the page goes, and why. That's in
// line with the pages around it, or on a dot, and never on something else.
import {
  briefly,
  CORNER,
  EDGE,
  gapsTo,
  type Guide,
  guidesFor,
  hasGap,
  type Line,
  linesTo,
  nearBy,
  type Other,
  type Pulled,
  sizeGuide,
  sizesTo,
  WHOLE,
} from "#board/in-line";
import { steady } from "#board/reading";
import { type Point, type Rect, size, start, stretch, type Way } from "#board/rect";
import { about, BESIDE, dotsApart, dotsNear, Hold, type Off, offBy } from "#board/snap";
import {
  freePlace,
  freePlaceFor,
  type Going,
  isFree,
  type Pane,
  type Taken,
  type View,
} from "#board/view";

/** What is around that page right now. */
export interface Around {
  readonly pages: readonly Other[];
  /** It can't lie on any of these. */
  readonly taken: readonly Taken[];
  /**
   * When somebody pulls several at once, these are all of them, each counted from the corner of what clicks into the lines.
   * They stay together, and none of them can lie on anything.
   */
  readonly parts?: readonly Going[] | undefined;
  readonly view: View;
  readonly pane: Pane;
  /** How far off this hand may be, in pixels of the window. Without that, the page clicks into nothing. */
  readonly reach: number | undefined;
}
/** Where the page goes, and why. */
export interface Put {
  readonly rect: Rect;
  readonly guides: readonly Guide[];
  /** What it has clicked into. The dots don't count, because there is one near everywhere. */
  readonly holds: readonly string[];
}
export interface Placed extends Put {
  /** It's where the hand has it. Otherwise something was in its way there. */
  readonly isThere: boolean;
}
/** Whether a hand moves it, draws a new one from its corner on, or only presses somewhere. */
export type How = "moved" | "drawn" | "pressed";

/** What it could be in line with. */
interface Beside {
  readonly pages: readonly Other[];
  readonly pulled: Pulled;
  /** So far the dots are from each other. */
  readonly apart: number;
}
/** A place for it in one direction, and what speaks against that. */
interface Option {
  readonly at: number;
  readonly cost: number;
  readonly line?: Line;
}
/** Across, and down. */
type Options = readonly (readonly Option[])[];
type Lines = readonly (Line | undefined)[];
const isInLine = ([best]: readonly Option[]): boolean =>
  best?.line !== undefined && !best.line.isDot;
/** No page is smaller than this. */
const SMALLEST = 200;
const BOTH = [0, 1] as const;

export class PagePull {
  private readonly holds = [new Hold<Line>(), new Hold<Line>()] as const;
  /** Where the hand has it, but this doesn't tremble along. */
  private calm: Point | undefined;

  /** `raw` is where the hand has it. Where there is no room for it, it goes to the nearest free place. */
  put(raw: Rect, around: Around, how: How): Placed {
    const { view, pane, reach } = around;
    if (reach === undefined) {
      const hand = rounded(raw, 1);
      const rect = rounded(freeFor(hand, around), 1);
      return { rect, isThere: isAt(rect, hand), guides: [], holds: this.keep([]) };
    }
    const off = offBy(reach, view.zoom);
    const calm = this.follow(raw, off);
    const free = freeFor(calm, around);
    const beside: Beside = {
      pages: nearBy(around.pages, raw, view, pane),
      pulled: how === "drawn" ? CORNER : WHOLE,
      apart: dotsApart(view.zoom),
    };
    const own = how === "moved" ? off : about(off);
    let options = this.optionsAt(raw, calm, beside, () => own);
    // One that would hang out of the window goes back into it. But not where it's in line with others.
    const isThere = isAt(free, calm) || (hasRoom(calm, around) && options.some(isInLine));
    if (!isThere) {
      // Mostly it only gives way in one direction. In the other one, it's still where the hand has it.
      const givesWay = (way: Way): boolean => start(free, way) !== start(calm, way);
      const from = { ...raw, x: givesWay(0) ? free.x : raw.x, y: givesWay(1) ? free.y : raw.y };
      const offIn = (way: Way): Off => (givesWay(way) ? about(off) : own);
      options = this.optionsAt(from, free, beside, offIn);
    }
    const { rect, guides, holds, best } = this.settle((isOut) => {
      const canBe = ([x, y]: Point): boolean => hasRoom({ ...raw, x, y }, around);
      const found = bestOf(
        options.map((all) => all.filter(({ line }) => !line || !isOut(line))),
        canBe,
      );
      const [x, y] = found ? [found[0].at, found[1].at] : [free.x, free.y];
      // The middle between two others can be at half of a pixel.
      const place = rounded({ ...raw, x, y }, 2);
      const lines = [found?.[0].line, found?.[1].line] as const;
      const seen = lines.map((line) => ({ pulled: beside.pulled, holds: line }));
      return { rect: place, best: found, lines, guides: guidesFor(place, beside.pages, seen) };
    });
    return { rect, guides, holds, isThere: isThere && best !== undefined };
  }
  /** Where it could go across and down, for a page that is here. `calm` is the same place without any trembling. */
  private optionsAt(
    from: Rect,
    calm: Rect,
    { pages, pulled, apart }: Beside,
    offIn: (way: Way) => Off,
  ): Options {
    return BOTH.map((way) => {
      const lines = [
        ...linesTo(way, from, pages, pulled),
        ...gapsTo(way, from, calm, pages, pulled),
      ];
      return optionsOf(this.holds[way], start(from, way), lines, apart, offIn(way));
    });
  }
  /** The same for its right edge, its lower one, or both. `raw` is how large the hand has it. */
  stretch(raw: Rect, ways: readonly Way[], around: Around, least = SMALLEST): Put {
    const { view, pane, reach } = around;
    const pages = nearBy(around.pages, raw, view, pane);
    const longWith = (way: Way, line: Line | undefined): number =>
      size(raw, way) + (line ? line.at - start(raw, way) : 0);
    const { rect, guides, holds } = this.settle((isOut) => {
      const lines = BOTH.map((way) =>
        ways.includes(way) && reach !== undefined
          ? this.edgeOf(
              raw,
              way,
              pages,
              dotsApart(view.zoom),
              offBy(reach, view.zoom),
              (line) => isOut(line) || !canBeLong(longWith(way, line), least),
            )
          : undefined,
      );
      const large = ways.reduce<Rect>((now, way) => {
        const first = start(raw, way);
        const long = Math.max(least, Math.round(longWith(way, lines[way])));
        return stretch(now, way, first, first + long);
      }, raw);
      const seen = lines.map((line) => line && { pulled: EDGE, holds: line });
      return { rect: large, lines, guides: guidesFor(large, pages, seen) };
    });
    const sizes = ways.map((way) => {
      const long = size(rect, way);
      const like = reach && pages.find((one) => size(one, way) === long)?.name;
      const says = like ? `${long} as ${briefly(like)}` : String(long);
      return sizeGuide(way, rect, BESIDE / view.zoom, says);
    });
    return { rect, holds, guides: [...guides, ...sizes] };
  }
  private edgeOf(
    raw: Rect,
    way: Way,
    pages: readonly Other[],
    apart: number,
    off: Off,
    isOut: (line: Line) => boolean,
  ): Line | undefined {
    const lines = [
      ...linesTo(way, raw, pages, EDGE),
      ...gapsTo(way, raw, raw, pages, EDGE),
      ...sizesTo(way, raw, pages),
    ].filter((line) => !isOut(line));
    const [first, long] = [start(raw, way), size(raw, way)];
    const dots = dotsNear(first + long, apart).map((dot) => ({ ...dot, at: dot.at - long }));
    const own = { ...off, most: apart * 2 };
    return this.holds[way].near(first, lines, off)[0] ?? this.holds[way].near(first, dots, own)[0];
  }
  /**
   * Finds a place, and holds what the page has clicked into there. When one doesn't see a distance after all, it tries
   * without that one.
   */
  private settle<Found extends Pick<Put, "guides"> & { readonly lines: Lines }>(
    find: (isOut: (line: Line) => boolean) => Found,
  ): Found & Pick<Put, "holds"> {
    const out = new Set<string>();
    for (;;) {
      const found = find(({ key }) => out.has(key));
      const lies = BOTH.flatMap((way) => {
        const line = found.lines[way];
        return line?.isGap && !hasGap(way, found.guides) ? [line.key] : [];
      });
      if (lies.length === 0) {
        return { ...found, holds: this.keep(found.lines) };
      }
      lies.forEach((key) => out.add(key));
    }
  }
  private follow(raw: Rect, { tremble }: Off): Rect {
    const hand: Point = [raw.x, raw.y];
    this.calm = steady(this.calm ?? hand, hand, tremble * 2);
    return { ...raw, x: this.calm[0], y: this.calm[1] };
  }
  /** Says what it has clicked into now. */
  private keep(lines: Lines): readonly string[] {
    BOTH.forEach((way) => this.holds[way].keep(lines[way]));
    return lines.flatMap((line, way) => (line && !line.isDot ? `${way} ${line.key}` : []));
  }
}
/** All that goes along when it's here. */
const allAt = (at: Rect, { parts }: Around): readonly Going[] =>
  parts?.map((one) => ({ ...one, x: at.x + one.x, y: at.y + one.y })) ?? [at];
const hasRoom = (at: Rect, around: Around): boolean =>
  allAt(at, around).every((one) => isFree(one, around.taken));
/** The nearest place where nothing that goes along lies on anything. */
function freeFor(at: Rect, around: Around): Rect {
  const { taken, view, pane, parts } = around;
  if (!parts) {
    return freePlace(at, taken, view, pane);
  }
  const all = allAt(at, around);
  const [was, is] = [all[0] ?? at, freePlaceFor(all, taken, view, pane)[0] ?? at];
  return { ...at, x: at.x + (is.x - was.x), y: at.y + (is.y - was.y) };
}
/** A page has a whole number of pixels. So it can't always end where a line is. */
const canBeLong = (long: number, least: number): boolean =>
  long >= least && Math.abs(long - Math.round(long)) < 0.01;
const isAt = (one: Rect, two: Rect): boolean => one.x === two.x && one.y === two.y;
/** To a whole pixel of the board, or to half of one. */
const rounded = (rect: Rect, parts: number): Rect => ({
  ...rect,
  ...{ x: Math.round(rect.x * parts) / parts, y: Math.round(rect.y * parts) / parts },
});
/** The best one first. A dot only counts where nothing else is near, and it's still better than none. */
function optionsOf(
  hold: Hold<Line>,
  at: number,
  lines: readonly Line[],
  apart: number,
  off: Off,
): readonly Option[] {
  const farTo = (line: Line, k: number): number => (k === 0 ? 0 : Math.abs(line.at - at));
  const near = hold.near(at, lines, off);
  const dots = hold.near(at, dotsNear(at, apart), { ...off, most: apart * 2 });
  const second = off.most + off.tremble * 2;
  return [
    ...near.map((line, k) => ({ at: line.at, cost: farTo(line, k), line })),
    ...dots.map((line, k) => ({ at: line.at, cost: second + farTo(line, k), line })),
    { at, cost: second + apart * 3 },
  ];
}
/** Of all places that can be, the one with the least against it. */
function bestOf(
  [across = [], down = []]: Options,
  canBe: (at: Point) => boolean,
): readonly [Option, Option] | undefined {
  let best: readonly [Option, Option] | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const x of across) {
    for (const y of down) {
      if (x.cost + y.cost < least && canBe([x.at, y.at])) {
        [best, least] = [[x, y], x.cost + y.cost];
      }
    }
  }
  return best;
}
