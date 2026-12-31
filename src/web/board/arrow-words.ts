// Where the words of the arrows stand on the board. They are always as large, however far away one is. So for another
// zoom they can have other places, but not while the view only moves.
import { center, end, holds, type Point, type Rect, spanOf } from "#board/rect";
import { onPane, rectOnPane } from "#board/view";
import { HIGH, PAD, placeWords } from "#board/words-on-arrows";
import { STEP as HEIGHT } from "#engine/heights";
import { type Lead, leadsSeen, pagesOf } from "#web/board/arrows";
import { rectWithLooks, seenRect } from "#web/board/lying";
import type { Surface } from "#web/board/surface";
import { titleLetters, titlesAbove, widthsAbove } from "#web/board/titles";
import { writtenOn } from "#web/board/written";

/** From further away than this, one only sees the lines. */
const READABLE = 0.3;
/**
 * So much larger or smaller the board can get before words look for another place. What is free from further away
 * stays free on the way nearer, so it's always the next smaller step.
 */
const NEARER = 1.05;
const STEP = Math.log(NEARER);
const stepBelow = (zoom: number): number =>
  Math.exp(Math.floor(Math.log(zoom) / STEP + 1e-9) * STEP);
/** From the side, a pixel of the window covers up to so many of the board. */
const ASKEW = 8;
/** So far around all pages one still sees something when all of them are in sight: beside them, above and below. */
const [SIDE, TOP, BOTTOM] = [24, 60, 14];

interface Placed {
  readonly leads: readonly Lead[];
  readonly zoom: number;
  readonly looks: Surface["looks"];
  readonly sentences: Surface["sentences"]["all"];
  /** What is written near them, in pixels of the window at this zoom. */
  readonly written: readonly Rect[];
  /** The middle of the words, on the board. */
  readonly places: ReadonlyMap<string, Point>;
}
const placed = new WeakMap<Surface, Placed>();

/** Where the words of the arrows stand in the window, by the names of the arrows. One without room isn't there. */
export function wordsSeen(surface: Surface, leads = leadsSeen(surface)): ReadonlyMap<string, Rect> {
  const { view, pane, led, hovered } = surface;
  const found = new Map<string, Rect>();
  if (view.zoom < READABLE || leads.length === 0) {
    return found;
  }
  const now = placesOf(surface, leads);
  for (const lead of leads) {
    const isMeant = lead.name === led || lead.name === hovered;
    const at = now.places.get(lead.name) ?? (isMeant ? alone(surface, lead, now) : undefined);
    if (at && lead.does !== "") {
      const [[x, y], wide] = [onPane(view, pane, at), wideOf(surface, lead)];
      found.set(lead.name, { x: x - wide / 2, y: y - HIGH / 2, wide, high: HIGH });
    }
  }
  return found;
}
/** Everything that stands on the board from here: pages with their names, sentences, and arrows with their words. */
export function drawnSpan(surface: Surface): Rect | undefined {
  const { sheets, sentences, view, pane } = surface;
  const top = Math.max(30, 30 / view.zoom);
  const pages = sheets.all.map((sheet) => {
    const { x, y, wide, high } = rectWithLooks(surface, sheet);
    return { x, y: y - top, wide, high: high + top };
  });
  const notes = sentences.from(view.zoom).map(({ rect }) => rect);
  if (pages.length + notes.length === 0) {
    return undefined;
  }
  const leads = leadsSeen(surface);
  const words = [...wordsSeen(surface, leads).values()].map(({ x, y, wide, high }) => ({
    x: view.x + (x - pane.wide / 2) / view.zoom,
    y: view.y + (y - pane.high / 2) / view.zoom,
    wide: wide / view.zoom,
    high: high / view.zoom,
  }));
  return spanOf([...pages, ...notes, ...leads.flatMap(({ pieces }) => pieces), ...words]);
}
const wideOf = ({ looks }: Surface, { does }: Lead): number =>
  looks.wideOf(does, titleLetters(looks.skin.words)) + PAD * 2;
/** While the view goes somewhere by itself, what is free there counts already. So nothing jumps on the way. */
function zoomFor({ view, goal, ahead }: Surface, before: Placed | undefined): number {
  const there = goal ?? ahead;
  const zoom = stepBelow(Math.min(view.zoom, there?.zoom ?? view.zoom));
  return there && before && before.zoom <= view.zoom ? Math.max(before.zoom, zoom) : zoom;
}
function placesOf(surface: Surface, leads: readonly Lead[]): Placed {
  const { looks, sentences } = surface;
  const before = placed.get(surface);
  const zoom = zoomFor(surface, before);
  const isKnown =
    before?.zoom === zoom &&
    before.looks === looks &&
    before.sentences === sentences.all &&
    before.leads.length === leads.length &&
    before.leads.every((lead, k) => lead === leads[k]);
  if (isKnown) {
    return before;
  }
  const written = writtenNear(surface, leads, zoom);
  const pages = surface.sheets.all.flatMap(({ name }) => {
    const rect = seenRect(surface, name);
    return rect ? [{ name, rect: scaled(rect, zoom) }] : [];
  });
  const { x, y, wide, high } = spanOf(pages.map(({ rect }) => rect));
  const seen = {
    ...{ x: x - SIDE, y: y - TOP },
    ...{ wide: wide + SIDE * 2, high: high + TOP + BOTTOM },
  };
  const places = new Map<string, Point>();
  const words: Rect[] = [];
  /** Those that one always sees come first. So their words stay when somebody looks at another page. */
  for (const isAlways of [true, false]) {
    // An arrow that says nothing here still has a line and a head.
    const there = leads.filter((lead) => lead.isAlways || !isAlways);
    const speakers = there.map((lead) => {
      const [home, goal] = pagesOf(lead);
      return {
        ...{ name: lead.name, does: lead.isAlways === isAlways ? lead.does : "" },
        path: lead.path.map(([left, top]): Point => [left * zoom, top * zoom]),
        pages: pages.flatMap((page) => (home === goal && page.name === home ? [] : [page.rect])),
      };
    });
    const own = placeWords(
      speakers,
      (does) => looks.wideOf(does, titleLetters(looks.skin.words)),
      [...written, ...words],
      seen,
    );
    for (const [k, rect] of own.entries()) {
      if (rect) {
        words.push(rect);
        places.set(there[k]?.name ?? "", [center(rect, 0) / zoom, center(rect, 1) / zoom]);
      }
    }
  }
  const found = { leads, zoom, looks, sentences: sentences.all, written, places };
  placed.set(surface, found);
  return found;
}
const scaled = ({ x, y, wide, high }: Rect, by: number): Rect => ({
  ...{ x: x * by, y: y * by, wide: wide * by, high: high * by },
});
/** What one can read on all pages that the words of these arrows could get to, above all pages, and beside them. */
function writtenNear(surface: Surface, leads: readonly Lead[], zoom: number): readonly Rect[] {
  const { sheets, sentences, looks } = surface;
  const by = (Math.max(...leads.map((lead) => wideOf(surface, lead))) + HIGH * 2) / zoom;
  const pieces = leads.flatMap((lead) => lead.pieces);
  const isNear = (page: Rect): boolean =>
    pieces.some(
      (one) =>
        one.x < end(page, 0) + by &&
        one.y < end(page, 1) + by &&
        end(one, 0) > page.x - by &&
        end(one, 1) > page.y - by,
    );
  // Until words look for another place, one can come a bit nearer. There, other names have room, and headings are of
  // another size. So whatever one sees at both ends of that way counts.
  const ends = [zoom, zoom * NEARER];
  const widths = widthsAbove(looks.skin.words, looks.wideOf);
  const names = ends.map((from) => titlesAbove(surface, from, widths));
  return [
    ...sheets.all.flatMap((sheet, k) => {
      const page = seenRect(surface, sheet.name);
      const [left, top] = [sheet.at[0] * zoom, sheet.at[1] * zoom];
      // A name can go on far beside its page, so all of them count.
      const above = names.flatMap((all) => all[k] ?? []);
      const inside = page && isNear(page) ? writtenOn(sheet, zoom, looks) : [];
      return [...above, ...inside].map((one) => ({ ...one, x: one.x + left, y: one.y + top }));
    }),
    ...ends.flatMap((from) => sentences.from(from).map(({ rect }) => scaled(rect, zoom))),
  ];
}
/** Nobody has room for its words. But the hand means this arrow, so they lie on top of others, or in its middle. */
function alone({ looks }: Surface, lead: Lead, { zoom, written }: Placed): Point {
  const letters = titleLetters(looks.skin.words);
  const path = lead.path.map(([x, y]): Point => [x * zoom, y * zoom]);
  const [rect] = placeWords([{ ...lead, path }], (does) => looks.wideOf(does, letters), written);
  return rect
    ? [center(rect, 0) / zoom, center(rect, 1) / zoom]
    : [center(lead.piece, 0), center(lead.piece, 1)];
}

// --- finding them

/** Where something is in the window, by its name: a box, or an arrow around its words, as large as its longest piece. */
export function seenAt(surface: Surface, name: string): Rect | undefined {
  const { view, pane } = surface;
  const rect = seenRect(surface, name);
  const lead = rect ? undefined : leadsSeen(surface).find((one) => one.name === name);
  if (!lead) {
    return rect && rectOnPane(view, pane, rect);
  }
  const seen = rectOnPane(view, pane, lead.piece);
  const words = wordsSeen(surface).get(name) ?? seen;
  const [x, y] = [center(words, 0) - seen.wide / 2, center(words, 1) - seen.high / 2];
  return { ...seen, x, y };
}
/** An arrow at a point of the window: by its words, or by its line, which is so many pixels away from there. */
interface ArrowBy {
  readonly name: string;
  readonly isByWords: boolean;
  readonly far: number;
}
/**
 * The name of the arrow at this point of the window: by its words, or by its line, which can be so far away. Of several
 * lines it's the nearest one.
 */
export const arrowNear = (surface: Surface, at: Point, near: number): string | undefined =>
  arrowBy(surface, at, near)?.name;
export function arrowBy(surface: Surface, at: Point, near: number): ArrowBy | undefined {
  const { led, hovered } = surface;
  // All arrows lie one step above the board.
  const hand = surface.flat(at, HEIGHT);
  const words = [...wordsSeen(surface)].filter(([, rect]) => holds(rect, hand, 2));
  // Those that the hand means can lie on others.
  const [own] = words.find(([one]) => one === led || one === hovered) ?? words[0] ?? [];
  if (own !== undefined) {
    return { name: own, isByWords: true, far: 0 };
  }
  let found: ArrowBy | undefined;
  for (const { name, pieces } of near > 0 ? leadsSeen(surface) : []) {
    for (const piece of pieces) {
      const far = farTo(surface, at, piece, near);
      found = far <= (found?.far ?? near) ? { name, isByWords: false, far } : found;
    }
  }
  return found;
}
/** How far this point of the window is from a straight piece of an arrow. It only has to be right when that is `near`. */
function farTo(surface: Surface, at: Point, piece: Rect, near: number): number {
  const { view, camera } = surface;
  const [x, y] = surface.pointAt(at, HEIGHT);
  if (!camera) {
    const far = Math.max(piece.x - x, x - end(piece, 0), piece.y - y, y - end(piece, 1));
    return far * view.zoom;
  }
  // The rest of a long one can be behind whoever looks. From the side, so near in the window is a bit further on the board.
  const by = (near * ASKEW) / view.zoom;
  const [left, right] = [Math.max(piece.x, x - by), Math.min(end(piece, 0), x + by)];
  const [top, bottom] = [Math.max(piece.y, y - by), Math.min(end(piece, 1), y + by)];
  return left > right || top > bottom
    ? Number.POSITIVE_INFINITY
    : farFrom(at, surface.seen([left, top], HEIGHT), surface.seen([right, bottom], HEIGHT));
}
/** How far a point is from a straight line that goes from here to there. */
function farFrom([x, y]: Point, [fromX, fromY]: Point, [toX, toY]: Point): number {
  const [across, down] = [toX - fromX, toY - fromY];
  const long = across * across + down * down || 1;
  const share = Math.max(0, Math.min(1, ((x - fromX) * across + (y - fromY) * down) / long));
  return Math.hypot(x - fromX - across * share, y - fromY - down * share);
}
