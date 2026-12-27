// What agents do right now, as one says it: "is thinking", "is drawing Magic". Their hands and their strokes tell that.
// And whoever has just been asked something thinks about it, before anybody hears of their hand.
import { nameIn } from "#bones/address";
import { keyOf, pagesIn } from "#board/whereabouts";
import type { Hand, Stroke, Who } from "#board/wire";

/** How long each of them counts without anything new, in milliseconds. The first one that there is counts. */
const LONG = {
  /** They have just drawn. */
  draws: 3000,
  /** Their hand says so. */
  does: 180_000,
  /** Somebody has asked them something. */
  asked: 60_000,
} as const;
type Why = keyof typeof LONG;
interface Doing {
  readonly says: string;
  readonly timer: number;
}
const THINKS = "is thinking";

export class Busy {
  private readonly all = new Map<string, Partial<Record<Why, Doing>>>();
  private readonly onChange: () => void;

  constructor(onChange: () => void) {
    this.onChange = onChange;
  }
  /** What this agent does, if it does anything. */
  of(who: Who): string | undefined {
    const { draws, does, asked } = this.all.get(keyOf(who)) ?? {};
    return (draws ?? does ?? asked)?.says;
  }
  /** Its hand says something else now. An empty one says that it has gone. */
  hear(who: Who, hand: Hand): void {
    if (!who.isAgent) {
      return;
    }
    const isGone = Object.keys(hand).length === 0;
    if (isGone) {
      this.put(who, "draws");
    }
    this.put(who, "does", doesNow(hand));
    if (isGone || hand.does === "thinks") {
      // From now on, its hand says how long that takes.
      this.put(who, "asked");
    }
  }
  drew({ by, changes }: Stroke): void {
    const pages = pagesIn(changes);
    if (by.isAgent && pages.length > 0) {
      this.put(by, "draws", `is drawing ${sayAll(pages)}`);
    }
  }
  /** Somebody has said something to it. What it was looking at before that is over. */
  ask(who: Who): void {
    if (this.all.get(keyOf(who))?.does?.says !== THINKS) {
      this.put(who, "does");
    }
    this.put(who, "asked", THINKS);
  }
  /** It has said something, so what it has drawn is done as well. Or nobody has heard what it was asked. */
  answer(who: Who): void {
    this.put(who, "asked");
    this.put(who, "draws");
  }
  /** After a while, there's one thing less to say. */
  private put(who: Who, why: Why, says?: string): void {
    const before = this.of(who);
    const own = { ...this.all.get(keyOf(who)) };
    clearTimeout(own[why]?.timer);
    delete own[why];
    if (says !== undefined) {
      own[why] = { says, timer: window.setTimeout(() => this.put(who, why), LONG[why]) };
    }
    this.all.set(keyOf(who), own);
    if (this.of(who) !== before) {
      this.onChange();
    }
  }
  close(): void {
    for (const own of this.all.values()) {
      Object.values(own).forEach(({ timer }) => clearTimeout(timer));
    }
  }
}
/** An agent that looks at nothing in particular has nothing to do. */
const doesNow = ({ does, box }: Hand): string | undefined =>
  does === "thinks"
    ? THINKS
    : does === "looks" && box !== undefined
      ? `is looking at ${nameIn(box)}`
      : undefined;
const sayAll = (names: readonly string[]): string =>
  names.length > 2 ? `${names.length} pages` : names.join(" and ");
