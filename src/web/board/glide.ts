// What one sees of a page while it changes: each box on its way from where it was to where it belongs.
import { type Moved, now } from "#board/follow";
import { isAgain, type Laid, numberOf, pathOf } from "#board/lay";
import { nameIn, writtenIn } from "#bones/address";
import { newPart, type Part } from "#engine/given";
import type { Page } from "#engine/page";

/** In so many milliseconds, a box does two thirds of its way. */
const PACE = 50;
/** And all of it, when only a hand has brought that about. */
const QUICK = 80;
/** Nobody sees less than this, in pixels of the page. */
const NOTHING = 0.25;
const NUMBERS = ["x", "y", "w", "h"] as const;
/** So much of a new box has to be open before its words come. Or they would hang out of it. */
const OPEN = 0.8;

export class Glide {
  /** The page as it will be. */
  goal: Laid;
  /** The same boxes, but where they are right now. */
  part: Part;
  private keys: readonly string[];
  /** The numbers of those that one saw already before the last stroke. */
  private known: ReadonlySet<number> = new Set();
  /** All of them have arrived. */
  private isThere = true;
  /** Until now, all of it was only what a hand would do. */
  private isGhost = false;
  /** Where a preview has moved or renamed boxes of the drawing. */
  private moved: Moved | undefined;
  /** So many milliseconds are left for a way that a hand has brought about. Any other one takes its time. */
  private left: number | undefined;
  /** What comes with a later step of a walk, by address and by number. It has its room already, but nobody sees it. */
  private names: ReadonlySet<string> = NOTHING_LATER;
  private later: ReadonlySet<number> = new Set();
  constructor(laid: Laid) {
    this.goal = laid;
    this.keys = keysOf(laid.page);
    this.part = partOf(laid);
  }

  /** Where an address of the drawing stands in `goal`, also while a preview gives boxes other names. */
  pathOf(path: string): string {
    return this.moved ? now(path, this.moved) : path;
  }
  /** The number of that box in `goal`, or -1. */
  numberOf(path: string): number {
    return numberOf(this.goal.page, this.pathOf(path));
  }

  /**
   * From now on it goes there. A new box is simply there. With a `ghost`, that's what a hand would do. Then the page that
   * its box lands on is right at once. Otherwise the others would still lie over it while they make room.
   */
  follow(
    laid: Laid,
    ghost?: { readonly box?: string; readonly moved?: Moved; readonly isAtOnce?: true },
  ): void {
    if (laid.part !== this.goal.part) {
      this.begin(laid, ghost?.moved);
      this.left = ghost || this.isGhost ? QUICK : undefined;
    }
    // The rest of the drawing can be another one all the same.
    [this.goal, this.isGhost, this.moved] = [laid, ghost !== undefined, ghost?.moved];
    if ((ghost?.box !== undefined || ghost?.isAtOnce) && !this.isThere) {
      this.finish();
    }
  }
  private begin(laid: Laid, nextMoved?: Moved): void {
    const before = this.part;
    const places = placesOf(this.goal.page, this.keys, this.moved, nextMoved);
    const keys = keysOf(laid.page);
    const part = partOf(laid);
    const known = new Set<number>();
    for (const { at, box, isBare } of laid.page.cells) {
      // Nobody sees a row that nobody drew, so that one is simply there.
      const was = isBare ? undefined : (places.get(keys[at] ?? "") ?? places.get(`=${box.name}`));
      if (was !== undefined && before.isThere[was]) {
        known.add(at);
        // One that isn't there any more goes nowhere. Nobody would see it, and every step would be a picture.
        for (const number of part.isThere[at] ? NUMBERS : []) {
          part[number][at] = before[number][was] ?? 0;
        }
      }
    }
    // The same boxes in the same places can still say something else now.
    part.moves = before.moves + 1;
    [this.keys, this.part, this.isThere, this.known] = [keys, part, false, known];
    this.leaveOut(laid);
  }
  /** One moment later. Says whether anything has moved. */
  step(milliseconds: number): boolean {
    if (this.isThere) {
      return false;
    }
    const share = this.shareIn(milliseconds);
    const { part, goal } = this;
    let isMoving = false;
    for (const number of NUMBERS) {
      const [nowAt, then] = [part[number], goal.part[number]];
      for (let at = 0; at < then.length; at++) {
        const [is, will] = [nowAt[at] ?? 0, then[at] ?? 0];
        if (is !== will && !this.isAwaited(at)) {
          const isLast = share === 1 || Math.abs(will - is) < NOTHING;
          nowAt[at] = isLast ? will : is + (will - is) * share;
          isMoving = true;
        }
      }
    }
    if (isMoving) {
      this.speak();
    }
    part.moves += isMoving ? 1 : 0;
    // After all of the way in one go, nothing is left for another picture.
    this.isThere = !isMoving || share === 1;
    return !this.isThere;
  }
  /** So much of the way that is left it does in this time. */
  private shareIn(milliseconds: number): number {
    const { left } = this;
    if (left === undefined) {
      return 1 - Math.exp(-milliseconds / PACE);
    }
    this.left = Math.max(0, left - milliseconds);
    // It begins fast and ends softly, but in time.
    return milliseconds < left ? 1 - (1 - milliseconds / left) ** 2 : 1;
  }

  // --- new boxes that open one after another

  /** Whether nobody had seen this box before the last stroke. */
  isFresh(at: number): boolean {
    return !this.known.has(at);
  }
  /** Nobody sees this box yet, but it's going to be there. */
  isAwaited(at: number): boolean {
    return this.goal.part.isThere[at] === true && this.part.isThere[at] !== true;
  }
  /** Whether there is any of them, but for those of a later step. */
  get isWaiting(): boolean {
    return this.goal.part.isThere.some((_, at) => this.isAwaited(at) && !this.later.has(at));
  }
  /** These wait until somebody opens them. */
  hide(boxes: readonly number[]): void {
    const { part } = this;
    const [isThere, words] = [[...part.isThere], [...part.words]];
    for (const at of boxes) {
      [isThere[at], words[at], part.w[at], part.h[at]] = [false, "", 0, 0];
    }
    this.part = { ...part, isThere, words, moves: part.moves + 1 };
  }
  /** One that waits opens now, from its upper left corner. */
  open(at: number): void {
    if (this.isAwaited(at) && !this.later.has(at)) {
      [this.part.isThere[at], this.isThere, this.left] = [true, false, undefined];
    }
  }
  /** Everything is there at once, and where it belongs. */
  finish(): void {
    this.part = { ...partOf(this.goal), moves: this.part.moves + 1 };
    this.isThere = true;
    this.leaveOut(this.goal);
  }

  // --- what a later step of a walk brings

  /** From now on nobody sees these. Comes back with those that one may see now, and they wait until somebody opens them. */
  leave(names: ReadonlySet<string>): readonly number[] {
    const before = this.later;
    this.names = names;
    this.leaveOut(this.goal);
    return [...before].filter((at) => !this.later.has(at) && this.isAwaited(at));
  }
  private leaveOut(laid: Laid): void {
    const { names, part } = this;
    this.later = names.size > 0 ? laterOn(laid, names) : new Set();
    const seen = [...this.later].filter((at) => part.isThere[at] === true);
    if (seen.length > 0) {
      this.hide(seen);
    }
  }
  /** Whoever is open wide enough says something. */
  private speak(): void {
    const { part, goal } = this;
    for (const [at, words] of goal.part.words.entries()) {
      const isOpen = (part.w[at] ?? 0) >= (goal.part.w[at] ?? 0) * OPEN;
      if (part.words[at] !== words && isOpen && !this.isAwaited(at)) {
        part.words[at] = words;
      }
    }
  }
}
const NOTHING_LATER: ReadonlySet<string> = new Set();
/** The last names of these addresses. All pages ask for the same ones. */
const lastNames = new WeakMap<ReadonlySet<string>, ReadonlySet<string>>();
/** The numbers of these boxes, and of all that is in them. What stands in a part is also called as it is there. */
function laterOn({ tree, page }: Laid, names: ReadonlySet<string>): ReadonlySet<number> {
  const found = new Set<number>();
  // Each step asks this for all boxes of the board, and only few of them have such a name at all.
  const lasts = lastNames.get(names) ?? new Set([...names].map(nameIn));
  lastNames.set(names, lasts);
  const isOne = (at: number): boolean => {
    const path = pathOf(page, at);
    return names.has(path) || (isAgain(page, at) && names.has(writtenIn(tree, path) ?? path));
  };
  for (const { at, up, within, box } of page.cells) {
    if (found.has(up) || found.has(within) || (lasts.has(box.name) && isOne(at))) {
      found.add(at);
    }
  }
  return found;
}
function partOf({ page, part }: Laid): Part {
  const { given, isThere, words, x, y, w, h } = part;
  const copies = { x: [...x], y: [...y], w: [...w], h: [...h] };
  return { ...newPart(page), given, isThere, words, ...copies };
}
/** What one knows a box by: the names of those around it, without the rows that nobody drew. */
function keysOf({ cells }: Page): readonly string[] {
  const keys: string[] = [];
  for (const { up, box, isBare } of cells) {
    const around = keys[up] ?? "";
    keys.push(isBare ? around : `${around}.${box.name}`);
  }
  return keys;
}
function placesOf(
  page: Page,
  keys: readonly string[],
  wasMoved: Moved | undefined,
  nextMoved: Moved | undefined,
): ReadonlyMap<string, number> {
  const back = new Map([...(wasMoved ?? [])].map(([from, to]) => [to, from]));
  const places = new Map<string, number>();
  for (const { at, box, isBare } of page.cells) {
    if (!isBare) {
      places.set(keys[at] ?? "", at);
      const current = pathOf(page, at);
      const drawn = back.get(current) ?? current;
      places.set(`.${nextMoved ? now(drawn, nextMoved) : drawn}`, at);
      // A box that somebody carries into another one still has its name.
      places.set(`=${box.name}`, at);
    }
  }
  return places;
}
