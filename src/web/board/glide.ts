// What one sees of a page while it changes: each box on its way from where it was to where it belongs.
import type { Laid } from "#board/lay";
import { newPart, type Part } from "#engine/given";
import type { Page } from "#engine/page";

/** In so many milliseconds, a box does two thirds of its way. */
const PACE = 50;
/** Nobody sees less than this, in pixels of the page. */
const NOTHING = 0.25;
const NUMBERS = ["x", "y", "w", "h"] as const;

export class Glide {
  /** The page as it will be. */
  goal: Laid;
  /** The same boxes, but where they are right now. */
  part: Part;
  private keys: readonly string[];
  /** All of them have arrived. */
  private isThere = true;
  constructor(laid: Laid) {
    this.goal = laid;
    this.keys = keysOf(laid.page);
    this.part = partOf(laid);
  }

  /** From now on it goes there. A new box is simply there. */
  follow(laid: Laid): void {
    if (laid === this.goal) {
      return;
    }
    const before = this.part;
    const places = new Map<string, number>();
    for (const { at, box, isBare } of this.goal.page.cells) {
      if (!isBare) {
        places.set(this.keys[at] ?? "", at);
        // A box that somebody carries into another one still has its name.
        places.set(`=${box.name}`, at);
      }
    }
    const keys = keysOf(laid.page);
    const part = partOf(laid);
    for (const { at, box, isBare } of laid.page.cells) {
      // Nobody sees a row that nobody drew, so that one is simply there.
      const was = isBare ? undefined : (places.get(keys[at] ?? "") ?? places.get(`=${box.name}`));
      if (was !== undefined && before.isThere[was]) {
        for (const number of NUMBERS) {
          part[number][at] = before[number][was] ?? 0;
        }
      }
    }
    // The same boxes in the same places can still say something else now.
    part.moves = before.moves + 1;
    [this.goal, this.keys, this.part, this.isThere] = [laid, keys, part, false];
  }
  /** One moment later. Says whether anything has moved. */
  step(milliseconds: number): boolean {
    if (this.isThere) {
      return false;
    }
    const share = 1 - Math.exp(-milliseconds / PACE);
    const { part, goal } = this;
    let isMoving = false;
    for (const number of NUMBERS) {
      const [now, then] = [part[number], goal.part[number]];
      for (let at = 0; at < then.length; at++) {
        const [is, will] = [now[at] ?? 0, then[at] ?? 0];
        if (is !== will) {
          now[at] = Math.abs(will - is) < NOTHING ? will : is + (will - is) * share;
          isMoving = true;
        }
      }
    }
    part.moves += isMoving ? 1 : 0;
    this.isThere = !isMoving;
    return isMoving;
  }
}
function partOf({ page, part }: Laid): Part {
  const { isThere, words, x, y, w, h } = part;
  const copies = { x: [...x], y: [...y], w: [...w], h: [...h] };
  return { ...newPart(page), isThere, words, ...copies };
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
