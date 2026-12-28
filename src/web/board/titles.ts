// The name of a page stands above it, always as large. Beside it stand the states of the page, and like small tabs the
// names of what lies on top of it. One reads them, and a hand takes the page by them, or presses one. So whoever draws
// them and the hand ask the same function.
import { type Heading, NAME } from "#board/heading";
import { FAR, inLine, waysToSay, type Word } from "#board/labels";
import { statesAt } from "#board/lay";
import { end, type Point, type Rect } from "#board/rect";
import { onPane, type Pane, type View } from "#board/view";
import { isLater } from "#board/walk";
import { nameIn } from "#bones/address";
import type { Part } from "#engine/given";
import type { Letters } from "#skin/skin";
import type { Sheet } from "#web/board/sheets";

export interface Title {
  /** What a press on it selects. */
  readonly path: string;
  /** What of the name there is room for. */
  readonly words: string;
  /** Where the words stand in the window. */
  readonly rect: Rect;
  /** It's no name, but one of the states of the page. A press shows that one. */
  readonly state?: Word;
  /** It says how many looks a part has. A press shows the next one. */
  readonly isLooks?: true;
}
const LETTERS = { size: 13, weight: 600, line: 18 } as const;
export const titleLetters = (words: Letters): Letters => ({ ...words, ...LETTERS });
/** Its states are as thin as what a page says. */
export const stateLetters = (words: Letters): Letters => ({
  ...titleLetters(words),
  weight: words.weight,
});
/** How wide something is that stands above a page: a name, or one of its states. */
export type WideOf = (words: string, isState?: boolean) => number;
export function widthsAbove(
  words: Letters,
  wideOf: (words: string, letters: Letters) => number,
): WideOf {
  const [names, states] = [titleLetters(words), stateLetters(words)];
  return (says, isState = false) => wideOf(says, isState ? states : names);
}
/** So far above its page. */
const ABOVE = NAME - LETTERS.line;
/** With less room than this, one couldn't read anything. */
const LEAST = 26;
/** The edge of a tab stands so far away from its words, and the tabs from each other. */
export const TAB = 6;
/** What is behind the name of a tab, and behind the state that a page shows. */
export const tabOf = ({ x, y, wide, high }: Rect): Rect => ({
  ...{ x: x - TAB, y: y - 1, wide: wide + TAB * 2, high: high + 2 },
});
export const ROUND = 6;
/** Between two states there is room for the patches of both. */
const APART = TAB * 2 + 2;
/** So high is the line above a page in which all of this stands, with the room around it. */
export const LINE = 30;
const BETWEEN = 8;
/** So far beyond its page a tab may go. Further away, the next page could begin. In pixels of the board. */
const BEYOND = 24;

/** A page: where it is right now, how large, and what lies on top of it. */
interface Lies extends Pick<Sheet, "name" | "at" | "tops"> {
  readonly glide: {
    readonly part: Pick<Part, "w" | "h" | "isThere" | "given">;
    readonly goal: { readonly part: Pick<Part, "w" | "h"> };
  };
}
/** How large it is. While it opens, the names already have their places as if it were open. */
const sizeOf = ({ glide: { part, goal } }: Lies, way: "w" | "h"): number =>
  Math.max(part[way][0] ?? 0, goal.part[way][0] ?? 0);
/** The board around the pages, as one sees it right now. */
export interface Around {
  readonly view: View;
  readonly pane: Pane;
  readonly sheets: { readonly all: readonly Lies[] };
  readonly sentences: { readonly from: (zoom: number) => readonly Pick<Heading, "rect">[] };
  /** What there is to say about the looks of a part that has no room for them. The first that fits is taken. */
  readonly library?:
    | { readonly wordsFor: (sheet: Pick<Lies, "name">) => readonly string[] }
    | undefined;
  /** What only comes with a later step of a walk has no tab yet. */
  readonly playing?: { readonly later: ReadonlySet<string> } | undefined;
}
/**
 * What stands above each page, in their order. The name of the page comes first, and may go on over the free room
 * beside the page. Then come the tabs, as long as there is room above the page. There is nothing above one that is
 * out of sight, has no room for its name, or only opens in a moment.
 */
export function titlesOn(around: Around, wideOf: WideOf): readonly (readonly Title[])[] {
  const { view, pane, sheets } = around;
  const rooms = roomsOn(around);
  return sheets.all.map((sheet, k) => {
    const [x, y] = onPane(view, pane, sheet.at);
    if (x > pane.wide || y < 0 || y - NAME > pane.high) {
      return [];
    }
    const titles = namesOf(sheet, rooms[k] ?? 0, view.zoom, wideOf, around).map(
      ({ path, says, left, room, state, isLooks }) => {
        // What there is to say about its looks is only there when all of it fits.
        const words = isLooks ? says : cut(says, room, wideOf);
        const wide = isLooks ? room : Math.min(wideOf(words), room);
        const rect = { x: x + left, y: y - NAME, wide, high: LETTERS.line };
        return { path, words, rect, ...(state && { state: { ...state, rect } }), isLooks };
      },
    );
    const last = titles.at(-1);
    return last && end(last.rect, 0) > 0 ? titles : [];
  });
}
/**
 * Where all of that is from so far away, wherever the view is: for each page from its upper left corner. A name that
 * ends with dots counts as far as its room goes, because it goes on there once somebody comes a bit nearer.
 */
export function titlesAbove(
  around: Omit<Around, "view" | "pane">,
  zoom: number,
  wideOf: WideOf,
): readonly (readonly Rect[])[] {
  const rooms = roomsFrom(around, zoom);
  return around.sheets.all.map((sheet, k) =>
    namesOf(sheet, rooms[k] ?? 0, zoom, wideOf, around).map(({ left, wide }) => ({
      ...{ x: left, y: -NAME, wide, high: LETTERS.line },
    })),
  );
}
interface Named {
  readonly path: string;
  readonly says: string;
  /** How far from the left side of the page it begins, how much room it has there, and how much of that it needs. */
  readonly left: number;
  readonly room: number;
  readonly wide: number;
  readonly state?: Word;
  readonly isLooks?: true;
}
/**
 * The name of a page, its states and the names of its tabs, as many as there is room for. `free` is all the room for the
 * first one, and for what there is to say about its looks.
 */
function namesOf(
  sheet: Lies,
  free: number,
  zoom: number,
  wideOf: WideOf,
  { library, playing }: Pick<Around, "library" | "playing">,
): readonly Named[] {
  const { name, tops, glide } = sheet;
  if (!glide.part.isThere[0] || free < LEAST) {
    return [];
  }
  const names: Named[] = [
    { path: name, says: name, left: 0, room: free, wide: Math.min(wideOf(name), free) },
  ];
  const over = Math.min(free, (sizeOf(sheet, "w") + BEYOND) * zoom);
  const behind = (): number => {
    const { left, wide } = names.at(-1) as Named;
    return left + wide + BETWEEN + TAB;
  };
  names.push(...statesBehind(sheet, behind(), over, zoom, wideOf));
  for (const path of tops) {
    // Only the name of the page has nothing behind it.
    const left = behind() + (names.length === 1 ? 0 : TAB);
    const room = over - left - TAB;
    if (room < LEAST) {
      break;
    }
    const says = nameIn(path);
    names.push({ path, says, left, room, wide: Math.min(wideOf(says), room) });
  }
  const left = behind();
  const looks = zoom < FAR ? [] : (library?.wordsFor(sheet) ?? []);
  const says = looks.find((one) => left + wideOf(one, true) <= free);
  if (says !== undefined) {
    const wide = wideOf(says, true);
    names.push({ path: name, says, left, room: wide, wide, isLooks: true });
  }
  // A tab that isn't there yet has its room already, so nothing moves when it comes.
  return playing ? names.filter(({ path }) => !isLater(playing.later, path)) : names;
}
/**
 * All states of a page, or the one that it shows. Without its tab, nobody would get to what lies on top. So the states get
 * shorter before a tab goes, and only as long as they have half of the room. From afar they go, as they do at the boxes.
 */
function statesBehind(
  { name: path, glide, tops }: Lies,
  x: number,
  over: number,
  zoom: number,
  wideOf: WideOf,
): readonly Named[] {
  const given = zoom < FAR ? undefined : statesAt(glide.part, 0);
  if (!given || given.isAgain) {
    return [];
  }
  const tabs = tops.reduce(
    (sum, top) => sum + BETWEEN + TAB * 2 + wideOf(nameIn(top)),
    tops.length > 0 ? TAB : 0,
  );
  const own = (words: string): number => wideOf(words, true);
  const start = { x, y: 0, high: LETTERS.line };
  const lines = waysToSay(given).map((all) => inLine(all, start, APART, own));
  const fits = (line: readonly Word[] | undefined, to: number): boolean => {
    const last = line?.at(-1);
    return last !== undefined && end(last.rect, 0) <= to;
  };
  const least = lines.at(-1);
  const line =
    lines.find((one) => fits(one, over - Math.min(tabs, (over - x) / 2))) ??
    (fits(least, over) ? least : undefined);
  return (line ?? []).map((state) => {
    const { wide, x: left } = state.rect;
    return { path, says: state.words, left, room: wide, wide, state };
  });
}
/** Those among the names above a page that show one of its states. */
export const statesAmong = (titles: readonly Title[]): readonly Word[] =>
  titles.flatMap(({ state }) => state ?? []);
/** What each board has answered last. While somebody only pushes it, all of that stays the same. */
const known = new WeakMap<Around, readonly [was: readonly unknown[], rooms: readonly number[]]>();
function roomsOn(around: Around): readonly number[] {
  const { sheets, sentences, view } = around;
  const now = [view.zoom, sentences.from(view.zoom)] as unknown[];
  for (const sheet of sheets.all) {
    now.push(sheet.at, sizeOf(sheet, "w"), sizeOf(sheet, "h"));
  }
  const [was = [], before = []] = known.get(around) ?? [];
  if (was.length === now.length && was.every((one, k) => one === now[k])) {
    return before;
  }
  const rooms = roomsFrom(around, view.zoom);
  known.set(around, [now, rooms]);
  return rooms;
}
/** How much room there is for the name of each page from so far away, in pixels of the window. */
function roomsFrom(around: Pick<Around, "sheets" | "sentences">, zoom: number): readonly number[] {
  const { all } = around.sheets;
  const alone = all.map(({ at }) => freeBeside(at, around, zoom));
  const hasName = alone.map((room) => room >= LEAST);
  // Whoever has no room for a name leaves what there is to the one before.
  return hasName.every(Boolean)
    ? alone
    : all.map(({ at }, k) => (hasName[k] ? freeBeside(at, around, zoom, hasName) : 0));
}
/**
 * How far it is from here to whatever comes next, right above a page that begins here. `hasName` says for each page
 * whether it has one there, and without that, all of them do. While somebody zooms, every page asks about all others
 * in each picture. So this takes no array apart, which is slow until a browser knows the loop well.
 */
function freeBeside(
  here: Point,
  { sheets, sentences }: Pick<Around, "sheets" | "sentences">,
  zoom: number,
  hasName?: readonly boolean[],
): number {
  const [x, y] = here;
  const name = NAME / zoom;
  const [from, to] = [y - name, y - ABOVE / zoom];
  const isBeside = (top: number, bottom: number): boolean => top < to && bottom > from;
  let next = Number.POSITIVE_INFINITY;
  for (let k = 0; k < sheets.all.length; k++) {
    const sheet = sheets.all[k] as Lies;
    const [left, top] = sheet.at;
    // A page that begins further to the right has its name there as well.
    const above = left > x && hasName?.[k] !== false ? name : 0;
    const isNearer = left < next && isBeside(top - above, top + sizeOf(sheet, "h"));
    if (isNearer && left + sizeOf(sheet, "w") > x) {
      next = Math.max(x, left);
    }
  }
  // A sentence can stand exactly at the upper end of the name.
  const nothing = 0.5 / zoom;
  for (const { rect } of sentences.from(zoom)) {
    if (rect.x < next && isBeside(rect.y, end(rect, 1) - nothing) && end(rect, 0) > x) {
      next = Math.max(x, rect.x);
    }
  }
  return (next - x) * zoom - BETWEEN;
}
/** So much of a name as there is room for. */
export function cut(name: string, room: number, wideOf: (words: string) => number): string {
  const whole = wideOf(name);
  if (whole <= room) {
    return name;
  }
  const upTo = (letters: number): string => `${name.slice(0, letters).trimEnd()}…`;
  // Mostly it's about so many of them. Some letters are wider than others.
  let letters = Math.min(name.length - 1, Math.ceil((name.length * room) / whole) + 1);
  while (letters > 1 && wideOf(upTo(letters)) > room) {
    letters -= 1;
  }
  return upTo(letters);
}
/** The name at this point of the window. That of a page is also a handle, so it's at least so wide. */
export function titleAt(titles: readonly Title[], [x, y]: Point, reach: number): Title | undefined {
  const found = titles.filter(
    ({ rect }, k) =>
      x >= rect.x - reach &&
      x <= Math.max(end(rect, 0), rect.x + (k === 0 ? 40 : 0)) + reach &&
      y >= rect.y - reach &&
      y <= end(rect, 1) + Math.min(reach, ABOVE),
  );
  // Of two that are as near, the tab. There is more room to take the page by its own name.
  return found.at(-1);
}
