// The boxes of one page. Whoever wants one or two of them gets just those. A list of all takes many times as long, and after each
// change it's another page.
import { remembered } from "#bones/remembered";
import type { Box, Entry } from "#bones/tree";

/** So many boxes are looked for one by one. Whoever wants more of a page gets a list of all, because that's quicker then. */
const FEW = 20;

/** A box, and what is around it from the inside out. An entry says that, too. */
export interface Around {
  readonly box: Box;
  readonly parent?: Around;
}
/** The same on the way through a page: its place in the one around it, and which box in it comes next. */
interface Step extends Around {
  readonly parent?: Step;
  readonly k: number;
  next: number;
}

/** One page, and what somebody has found on it so far. A box has one and the same entry, in whatever way somebody finds it. */
class OnPage {
  private readonly top: Entry;
  /** For each box those in it, by their place. As long as nobody wants all, these are only those that somebody has found. */
  private readonly made = new Map<Entry, Entry[]>();
  private list?: readonly Entry[];
  /** What somebody has found by its address. After a few times, that's every box. */
  private readonly byPath = new Map<string, Entry>();
  private looks = 0;
  constructor(box: Box) {
    this.top = { box, path: box.name };
  }

  /** Every box, each before what is inside it. */
  all(): readonly Entry[] {
    this.list ??= this.below(this.top);
    return this.list;
  }

  /** The box at exactly this address. */
  at(path: string): Entry | undefined {
    const known = this.byPath.get(path);
    if (known || this.looks > FEW) {
      return known;
    }
    this.looks += 1;
    if (this.looks > FEW) {
      this.all().forEach((entry) => this.byPath.set(entry.path, entry));
      return this.byPath.get(path);
    }
    const [found] = this.lastAt(path);
    if (found) {
      this.byPath.set(path, found);
    }
    return found;
  }
  /** The same with everything in it, in order. */
  within(path: string): readonly Entry[] {
    const found = this.at(path);
    if (!found?.box.inside) {
      return found ? [found] : [];
    }
    return [...this.lastAt(path)].reverse().flatMap((entry) => this.below(entry));
  }
  /**
   * The boxes at exactly this address, the last one first. In a drawing that is in order, there is only one. Before that, two
   * neighbors can have the same name, and then the last one counts.
   */
  private *lastAt(path: string, from = this.top): Generator<Entry> {
    if (from.path === path) {
      yield from;
      return;
    }
    const { inside = [] } = from.box;
    const start = from.path.length + 1;
    for (let k = inside.length - 1; k >= 0; k--) {
      // It can also be another name that only begins like this one. Then nothing in there has this address.
      if (path.startsWith((inside[k] as Box).name, start)) {
        yield* this.lastAt(path, this.entryIn(from, k));
      }
    }
  }

  /** The boxes that are like that, in order. It looks at the whole page, and only these get an entry. */
  *those(isIt: (box: Box, around?: Around) => boolean): Generator<Entry> {
    if (isIt(this.top.box)) {
      yield this.top;
    }
    let now: Step | undefined = { box: this.top.box, k: 0, next: 0 };
    while (now) {
      const k: number = now.next++;
      const box: Box | undefined = now.box.inside?.[k];
      if (!box) {
        now = now.parent;
        continue;
      }
      if (isIt(box, now)) {
        yield this.entryIn(this.entryOf(now), k);
      }
      if (box.inside) {
        now = { box, parent: now, k, next: 0 };
      }
    }
  }

  private below(entry: Entry): readonly Entry[] {
    const all: Entry[] = [];
    const walk = (one: Entry): void => {
      all.push(one);
      one.box.inside?.forEach((_, k) => walk(this.entryIn(one, k)));
    };
    walk(entry);
    return all;
  }
  private entryOf({ parent, k }: Step): Entry {
    return parent ? this.entryIn(this.entryOf(parent), k) : this.top;
  }
  /** The entry of a box by its place in this other one. */
  private entryIn(parent: Entry, k: number): Entry {
    let own = this.made.get(parent);
    if (!own) {
      own = [];
      this.made.set(parent, own);
    }
    const box = parent.box.inside?.[k] as Box;
    return (own[k] ??= { box, path: `${parent.path}.${box.name}`, parent });
  }
}

/** A page by its topmost box. Any other box can be one as well, with all that is in it. */
export const onPage = remembered((top) => new OnPage(top));
