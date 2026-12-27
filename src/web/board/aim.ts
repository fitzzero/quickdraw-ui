// What a hand would take or do at a point of the window. A finger needs more room around everything than a
// mouse.
import type { Lettering } from "#board/labels";
import { center, end, holds, other, type Point, type Rect, size, start } from "#board/rect";
import { under } from "#board/under";
import { onPane } from "#board/view";
import type { Letters } from "#skin/skin";
import { leadsSeen, wordsOf } from "#web/board/arrows";
import { type Grip, gripsFor, hasGrip } from "#web/board/grips";
import { isBelow, rectOn, seenRect, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { titleAt, titlesOn } from "#web/board/titles";

export { seenRect };
/** Everything here in pixels of the window. */
interface Reach {
  /** How far off this hand may be when it draws. */
  readonly slack: number;
  /** So near beside something small, it still means that. */
  readonly near: number;
  /** A name is at least so large for it. */
  readonly least: Size;
  /** Into an empty box it only draws when that is larger than this. It takes a smaller one, wherever it is on it. */
  readonly room: Size;
  /** Into a long one, a bar or a rail, it does from so many pixels on. */
  readonly bar: number;
  /** So far below a page without free room, it still draws the next box in there. */
  readonly below: number;
  /** So far inside of an edge it takes that edge. */
  readonly into: number;
  /**
   * So far outside of it, and so far beside its middle, where one sees the grip. But never along more than half
   * of the edge, or nobody could begin the next box right beside this one.
   */
  readonly grip: readonly [out: number, beside: number];
  /** So far outside of it anywhere else. There it's free room, and somebody draws the next box. */
  readonly rim: number;
  /** So far it goes before a press becomes something else. */
  readonly still: number;
  /** After so many milliseconds without moving, it lifts a box. */
  readonly patience: number;
  /** How large the dot is for it that an arrow comes out of. */
  readonly dot: number;
}
type Size = Pick<Rect, "wide" | "high">;
export const MOUSE: Reach = {
  ...{ slack: 9, near: 3, least: { wide: 44, high: 24 }, room: { wide: 90, high: 36 }, bar: 28 },
  ...{ below: 12, into: 4, grip: [7, 12], rim: 2 },
  ...{ still: 4, patience: 450, dot: 20 },
};
/** A finger takes an edge only by its grip. */
export const FINGER: Reach = {
  ...{ slack: 15, near: 10, least: { wide: 64, high: 44 }, room: { wide: 80, high: 48 }, bar: 35 },
  ...{ below: 28, into: 10, grip: [16, 24], rim: Number.NEGATIVE_INFINITY },
  ...{ still: 8, patience: 380, dot: 44 },
};
export interface Target {
  readonly sheet: Sheet;
  readonly path: string;
  readonly isThing: boolean;
  /** One of the names above the page. A hand takes the whole page by those. */
  readonly isName?: boolean;
  /** The page is so far away that a hand can only mean all of it. */
  readonly isFar?: boolean;
}
/** How large words are, for whatever a hand could take by them. */
export interface Measure {
  readonly lettering: Lettering;
  readonly titles: Letters;
}

/** From so far away that a page is only this many names wide, nobody draws in it. */
const FAR = 2;
/** Nor from where nobody can read any more what is in it, however wide it is. */
const LEGIBLE = 0.22;
export function targetAt(
  surface: Surface,
  at: Point,
  { near, least, room, bar, below }: Reach,
  { lettering, titles }: Measure,
): Target | undefined {
  const { sheets } = surface;
  const { zoom } = surface.view;
  const point = surface.pointAt(at);
  const isFar = (sheet: Sheet): boolean =>
    zoom < LEGIBLE || rectOn(sheet).wide * zoom < least.wide * FAR;
  const farPage = (reach: number): Target | undefined => {
    const sheet = surface.sheetAt(point, reach);
    return sheet && isFar(sheet)
      ? { sheet, path: sheet.name, isThing: true, isFar: true }
      : undefined;
  };
  // From afar the names are as large as the pages. So whoever is on a page means that one.
  const onPage = farPage(0);
  if (onPage) {
    return onPage;
  }
  const names = titlesOn(surface, (words) => lettering.wideOf(words, titles));
  const [name, box] = [least, room].map((one) => ({
    ...{ wide: one.wide / zoom, high: one.high / zoom },
  })) as [Size, Size];
  const aim = { reach: near / zoom, least: name, room: box, bar: bar / zoom };
  for (const [k, sheet] of [...sheets.all.entries()].reverse()) {
    const inPage: Point = [point[0] - sheet.at[0], point[1] - sheet.at[1]];
    const found = isFar(sheet) ? undefined : under(sheet.laid, inPage, { ...lettering, zoom }, aim);
    if (found) {
      return { sheet, ...found };
    }
    const title = titleAt(names[k] ?? [], at, near);
    if (title) {
      return { sheet, path: title.path, isThing: true, isName: true, isFar: isFar(sheet) };
    }
  }
  const short = sheets.all.find((sheet) => !isFar(sheet) && isBelow(sheet, point, below / zoom));
  return short ? { sheet: short, path: short.name, isThing: false } : farPage(near / zoom);
}
/** The number of the sentence at this point of the window, as one sees it from here. */
export function noteAt(surface: Surface, at: Point, { near, least }: Reach): string | undefined {
  const { zoom } = surface.view;
  const point = surface.pointAt(at);
  const isOnPage = surface.sheetAt(point) !== undefined;
  const found = surface.sentences.from(zoom).filter(({ rect, by }) => {
    // Somebody who presses on a page means that one, however near a sentence is.
    const reach = isOnPage ? 0 : Math.max(near, (least.high - rect.high * zoom) / 2) / zoom;
    return by > 0 && holds(rect, point, reach);
  });
  // What was written last lies on top.
  return found.at(-1)?.id;
}
/**
 * So near beside a page, a finger that pulls into it draws there: a thumb doesn't hit an edge. A line that begins
 * or ends so near belongs to the page, too.
 */
export const BESIDE = 28;
/** The name of the arrow at this point of the window: by its words, or by its line where nothing else can be taken. */
export function leadAt(
  surface: Surface,
  at: Point,
  { near }: Reach,
  { lettering, titles }: Measure,
  target: Target | undefined,
): string | undefined {
  const [point, by] = [surface.pointAt(at), (near + 2) / surface.view.zoom];
  const found = leadsSeen(surface).filter((lead) => {
    const words = wordsOf(surface, lead, (text) => lettering.wideOf(text, titles));
    const isOn = !target?.isThing && lead.pieces.some((piece) => holds(piece, point, by));
    return isOn || (words && holds(words, at, 2));
  });
  return found.at(-1)?.name;
}
/** The page that a finger is about to pull into, from right beside it. */
export function pageAhead(surface: Surface, [x, y]: Point, [toX, toY]: Point): Sheet | undefined {
  const near = BESIDE / surface.view.zoom;
  const far = (near * 1.5) / Math.max(1e-6, Math.hypot(toX - x, toY - y));
  const ahead = surface.sheetAt([x + (toX - x) * far, y + (toY - y) * far]);
  return ahead && surface.sheetAt([x, y], near) === ahead ? ahead : undefined;
}

/** So wide a strip beside a page a finger needs, to push the board there. */
const STRIP = 44;
/** Whether a page leaves no room beside it. Then a finger can't push the board, unless there are two. */
export function isFull({ view, pane }: Surface, sheet: Sheet): boolean {
  const { x, y, wide, high } = rectOn(sheet);
  const [[left, top], [right, bottom]] = [
    onPane(view, pane, [x, y]),
    onPane(view, pane, [x + wide, y + high]),
  ];
  const [beside, above] = [Math.max(left, pane.wide - right), Math.max(top, pane.high - bottom)];
  return beside < STRIP && above < STRIP + pane.bottom;
}

/** So far outside of what is selected the dot stands that an arrow comes out of. */
const OUT = 18;
/**
 * Where that dot is in the window: in the middle of the right side. For a finger it's at the lower corner, because
 * a finger takes the edges in their middle, and begins the next box beside the upper one. It stays in sight.
 */
export function dotAt(surface: Surface): Point | undefined {
  const { picked, view, pane, dot, act, canDraw } = surface;
  const isThere = dot > 0 && canDraw && !act && picked !== undefined;
  const rect = isThere ? seenRect(surface, picked) : undefined;
  if (!rect) {
    return undefined;
  }
  const [x, y] = onPane(view, pane, [rect.x, rect.y]);
  const [wide, high] = [rect.wide * view.zoom, rect.high * view.zoom];
  const inside = (from: number, by: number, room: number): number =>
    Math.min(from + by, Math.max(from, room - dot / 2));
  return [
    inside(x, wide + OUT, pane.wide),
    inside(y, dot === FINGER.dot ? high + OUT / 2 : high / 2, pane.high - pane.bottom),
  ];
}
/** The edges of what is selected at this point of the window. At a corner, those are two. */
export function edgesAt(
  surface: Surface,
  at: Point,
  { into, grip, rim }: Pick<Reach, "into" | "grip" | "rim">,
): readonly Grip[] {
  const { picked, view } = surface;
  const rect = picked === undefined ? undefined : seenRect(surface, picked);
  if (!rect) {
    return [];
  }
  const point = surface.pointAt(at);
  return gripsFor(surface).filter(({ way, isEnd }) => {
    const across = other(way);
    const inside = isEnd ? end(rect, way) - point[way] : point[way] - start(rect, way);
    const beside = Math.abs(point[across] - center(rect, across)) * view.zoom;
    const long = size(rect, across) * view.zoom;
    const isAtGrip = beside < Math.min(grip[1], long / 4) && hasGrip(rect, way, view.zoom);
    const out = (isAtGrip ? grip[0] : rim) / view.zoom;
    const isAlong = beside < long / 2 + out * view.zoom;
    // Of something small there has to be enough left to take it by.
    return isAlong && inside > -out && inside < Math.min(into / view.zoom, size(rect, way) / 5);
  });
}
