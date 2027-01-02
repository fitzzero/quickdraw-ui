// A menu stands at its button, also as HTML. A browser could find that place by itself, but it stays on the side that it
// chose last, and not every one looks again while something scrolls. So a page that runs says it in numbers, and they come
// from the same rule as those of the engine.
import {
  homesOf,
  isInSight,
  leastBeside,
  placeBeside,
  roomIn,
  setAway,
  type Spans,
} from "#engine/beside";
import { choiceKit } from "#engine/choice-kit";
import type { Part } from "#engine/given";
import { type Cell, isBlock, leastOf } from "#engine/page";
import { anchorOf } from "#twin/beside";
import { focusedIn, outwards } from "#web/focus";
import type { Spot, Twin } from "#web/twin";

/** The page, and every row in which something can stand at another box. */
function* partsOf(twin: Twin, part = twin.part): Generator<Part> {
  const { cells, hasStanding } = part.list;
  if (hasStanding) {
    yield part;
    for (const { at, rows } of cells) {
      for (const row of rows?.hasStanding ? twin.rowsAt(part, at) : []) {
        yield* partsOf(twin, row);
      }
    }
  }
}
const cellOf = ({ part, at }: Spot): Cell => part.list.cells[at] as Cell;
/** Whatever stands at another box right now. A menu at a box in another menu comes after that one. */
export function* standing(twin: Twin): Generator<Spot> {
  for (const part of partsOf(twin)) {
    yield* part.list.standing.filter((at) => part.isThere[at]).map((at) => ({ part, at }));
  }
}
/** Whether an element is the button of this menu, or in it. The drawing says which one that is. */
export function isButtonOf(twin: Twin, menu: Spot, element: Element | undefined): boolean {
  const { id } = cellOf(menu);
  const spots = [...outwards(element ?? null, twin.root)].flatMap((one) => twin.boxAt(one) ?? []);
  return spots.some((spot) => cellOf(spot).menus?.some((one) => one.id === id));
}

/** The boxes that something stands at, as far as they are there. In a list, that's the one in the right row. */
const homesFor = ({ part, at }: Spot): readonly Spot[] =>
  (cellOf({ part, at }).stands ?? []).flatMap((stand) => {
    const [own, number = 0] = homesOf(part, at, stand.at).at(-1) ?? [];
    return own ? [{ part: own, at: number }] : [];
  });

/** What a script has said about where something stands. */
interface Placed {
  readonly width: string;
  readonly minWidth: string;
  readonly maxHeight: string;
  readonly inset: string;
  readonly visibility: string;
}
/** Before it has a place. Between two edges, Safari would say something else about how high it is. */
const NOWHERE = {
  width: "",
  minWidth: "",
  maxHeight: "",
  inset: "0px auto auto 0px",
  visibility: "",
};
/** What the style sheet says for a page on which nothing runs doesn't count any more. */
const BY_HAND = { placeSelf: "start", positionTryFallbacks: "none", positionVisibility: "always" };
const NAMES = [
  ...["place-self", "position-try-fallbacks", "position-visibility"],
  ...["width", "min-width", "max-height", "inset", "visibility"],
];

export class Stands {
  /** Everything that has its place from here. */
  private readonly placed = new Map<HTMLElement, Placed>();
  /** For whatever stands at a box in a list: what somebody has pressed to open it. */
  private readonly opened = new WeakMap<HTMLElement, Element | undefined>();
  /** While nothing runs, a browser finds these by their names. */
  private readonly named = new Set<HTMLElement>();

  /** Whether there is anything that has to go along with a box. */
  get isAny(): boolean {
    return this.placed.size > 0;
  }
  /**
   * Finds the row for whatever stands at a box in a list: the one that somebody has pressed to open it. It stays there
   * until they press the button of the same menu in another row. Gives back what has gone to another button like that.
   */
  choose(twin: Twin, pressed?: Element): ReadonlySet<HTMLElement> {
    const moved = new Set<HTMLElement>();
    for (const part of partsOf(twin)) {
      for (const at of part.list.standing) {
        const [menu, spot] = [twin.elementAt(part, at), { part, at }];
        const before = this.opened.get(menu);
        if (!part.isThere[at]) {
          this.opened.delete(menu);
        } else if (!this.opened.has(menu)) {
          this.opened.set(menu, pressed);
        } else if (pressed !== before && isButtonOf(twin, spot, pressed)) {
          this.opened.set(menu, pressed);
          moved.add(menu);
        }
        settleRows(twin, spot, this.opened.get(menu));
      }
    }
    return moved;
  }
  /** Brings everything to its place. */
  settle(twin: Twin, seen?: number): void {
    this.forget();
    // With other colors, the page begins anew. So it may have forgotten the rows.
    this.choose(twin);
    const now = new Set<HTMLElement>();
    for (const spot of standing(twin)) {
      const element = twin.elementAt(spot.part, spot.at);
      now.add(element);
      this.place(twin, spot, element, seen);
    }
    this.letGo((element) => !now.has(element));
  }
  /**
   * Nothing runs from now on, or all of it goes onto paper. So a browser finds each place by itself, as the style sheet
   * says. That one only knows the first row of a list, and here is the right one.
   */
  rest(twin: Twin): void {
    this.forget();
    for (const home of [...standing(twin)].flatMap(homesFor)) {
      const element = twin.elementAt(home.part, home.at);
      element.style.setProperty("anchor-name", anchorOf(cellOf(home)));
      this.named.add(element);
    }
    this.letGo(() => true);
  }
  private forget(): void {
    for (const element of this.named) {
      element.style.removeProperty("anchor-name");
    }
    this.named.clear();
  }
  /** These get rid of their numbers. */
  private letGo(isGone: (element: HTMLElement) => boolean): void {
    for (const element of [...this.placed.keys()].filter(isGone)) {
      this.placed.delete(element);
      for (const name of NAMES) {
        element.style.removeProperty(name);
      }
    }
  }
  private place(twin: Twin, spot: Spot, element: HTMLElement, seen?: number): void {
    const cell = cellOf(spot);
    const { root, zoom } = twin;
    const homes = homesFor(spot).map((home) => twin.elementAt(home.part, home.at));
    const boxes = homes.map((home) => spansOf(home, zoom));
    const isSeen = homes.every((home, k) => isInSight(boxes[k] as Spans, viewsAround(home, zoom)));
    const isWhole = isSeen && homes.length === cell.stands?.length;
    const before = this.placed.get(element) ?? NOWHERE;
    // Whoever is in there goes on, wherever somebody else has moved its button.
    setAway(spot.part, spot.at, !isWhole && !element.contains(focusedIn(root)));
    if (spot.part.away.has(spot.at)) {
      this.write(element, { ...before, visibility: "hidden" });
      return;
    }
    const raw = spansOf(twin.elementAt(spot.part, cell.up), zoom);
    const below: Spans =
      cell.up === 0 && seen !== undefined
        ? [raw[0], [raw[1][0], Math.min(raw[1][1], raw[1][0] + seen)]]
        : raw;
    const { size, chosen } = standingSizeIn(twin, spot, cell, boxes, below);
    // First how wide it is, because how high it is depends on that. In percent, Safari keeps old heights in there.
    this.write(element, { ...before, ...size });
    const [[left, right], [top, bottom]] = spansOf(element, zoom);
    // Behind the last row of a list there is still a gap, which nobody sees.
    const own = [right - left, bottom - top - (isBlock(cell) ? cell.look.gap : 0)] as const;
    const [x, y] = placeBeside(chosen?.cell ?? cell, boxes, own, below);
    this.write(element, { ...size, inset: `${y}px auto auto ${x}px`, visibility: "" });
  }
  /**
   * Only what is new. A browser says these numbers a bit differently when one asks it, so this knows them by itself. But an
   * element that stays while its page gets another drawing has forgotten all of them.
   */
  private write(element: HTMLElement, next: Placed): void {
    const before = element.style.inset === "" ? undefined : this.placed.get(element);
    const isNew = ([name, value]: readonly [string, string]): boolean =>
      before?.[name as keyof Placed] !== value;
    const changed = Object.fromEntries(Object.entries(next).filter(isNew));
    Object.assign(element.style, before ? {} : BY_HAND, changed);
    this.placed.set(element, next);
  }
}

function standingSizeIn(
  twin: Twin,
  spot: Spot,
  cell: Cell,
  boxes: readonly Spans[],
  below: Spans,
): {
  readonly size: Pick<Placed, "width" | "minWidth" | "maxHeight">;
  readonly chosen: { readonly cap: number; readonly cell: Cell } | undefined;
} {
  const least = leastBeside(cell, boxes, below[0][1] - below[0][0]);
  const room = roomIn(below[1][1] - below[1][0]);
  const chosen: { readonly cap: number; readonly cell: Cell } | undefined = cell.isOptions
    ? choiceKit().cells?.optionsRoom(cell, boxes, below)
    : undefined;
  const cap = chosen
    ? chosen.cap
    : cell.holds && cell.size[1] >= 0
      ? Math.min(room, cell.size[1])
      : room;
  const minWidth = least > 0 ? `${Math.max(least, leastOf(cell, 0))}px` : "";
  const isLongOptions =
    cell.isOptions === true &&
    cell.size[0] < 0 &&
    twin.listAt(spot.part, cell.at + 1)?.isLong === true;
  return {
    size: { width: isLongOptions ? minWidth : "", minWidth, maxHeight: `${cap}px` },
    chosen,
  };
}

/** Tells the page and the buttons in the rows which row a menu is open for. */
function settleRows(twin: Twin, { part, at }: Spot, pressed: Element | undefined): void {
  const cell = cellOf({ part, at });
  const { id, stands = [] } = cell;
  const numbers = stands.find((one) => one.at.length > 1)?.at;
  if (!numbers) {
    return;
  }
  const before = part.rowsFor.get(at) ?? [];
  const activeOptionSpot = cell.isOptions
    ? choiceKit().options?.activeRowChoiceOf(part, at)
    : undefined;
  const activeEl = activeOptionSpot
    ? twin.elementAt(activeOptionSpot.part, activeOptionSpot.at)
    : undefined;
  let now: readonly Part[] = [];
  if (part.isThere[at]) {
    now = cell.isOptions
      ? (rowsWith(twin, part, numbers, activeEl) ?? [])
      : (rowsWith(twin, part, numbers, pressed) ?? firstRows(twin, part, numbers));
  }
  part.rowsFor.set(at, now);
  for (const row of new Set([...before, ...now])) {
    const isOpen = now.includes(row);
    if (row.open.has(id) !== isOpen) {
      row.open[isOpen ? "add" : "delete"](id);
      twin.tellMenus(row);
    }
  }
}
/** The rows that an element is in, from the outside in, when they are those of this list. */
function rowsWith(
  twin: Twin,
  part: Part,
  numbers: readonly number[],
  element: Element | undefined,
): readonly Part[] | undefined {
  const all = [...outwards(element ?? null, twin.root)].flatMap(
    (one) => twin.boxAt(one)?.part ?? [],
  );
  const parts = [...new Set(all)].reverse();
  const from = parts.indexOf(part) + 1;
  const rows = parts.slice(from, from + numbers.length - 1);
  const isTheirs = ({ list }: Part, k: number): boolean =>
    list === [part, ...rows][k]?.list.cells[numbers[k] ?? 0]?.rows;
  return rows.length === numbers.length - 1 && rows.every(isTheirs) ? rows : undefined;
}
/** Nobody has pressed anything, so it's the first row that one sees. */
function firstRows(twin: Twin, part: Part, numbers: readonly number[]): readonly Part[] {
  const rows: Part[] = [];
  for (const at of numbers.slice(0, -1)) {
    const list = twin.listAt(rows.at(-1) ?? part, at);
    const row = list?.seen[0] ?? list?.rows[0];
    if (!row) {
      break;
    }
    rows.push(row);
  }
  return rows;
}

function spansOf(element: Element, zoom: number): Spans {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  return [
    [left / zoom, right / zoom],
    [top / zoom, bottom / zoom],
  ];
}
/** What an element is in that scrolls. */
function viewsAround(element: Element, zoom: number): readonly Spans[] {
  const views: Spans[] = [];
  const next = (one: Element): Element | null => one.parentElement?.closest(".v,.w") ?? null;
  for (let view = next(element); view; view = next(view)) {
    views.push(spansOf(view, zoom));
  }
  return views;
}
