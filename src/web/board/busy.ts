// What agents do right now, as one says it: "is thinking", "is drawing Magic". Their hands and their strokes tell that.
import { nameIn } from "#bones/address";
import { keyOf, pagesIn } from "#board/whereabouts";
import type { Hand, Stroke, Who } from "#board/wire";

/** So long after a stroke, an agent still draws. In milliseconds. */
const DRAWS = 3000;
/** Whoever has said nothing for so long doesn't think any more. */
const QUIET = 180_000;

interface Does {
  readonly who: Who;
  readonly does: string | undefined;
  /** What it draws, and that counts more. */
  readonly draws: string | undefined;
  readonly timer: number;
}
export class Busy {
  private readonly all = new Map<string, Does>();
  private readonly onChange: () => void;

  constructor(onChange: () => void) {
    this.onChange = onChange;
  }
  /** Those that do something, the last one first. */
  get now(): readonly { readonly who: Who; readonly does: string }[] {
    const all = [...this.all.values()].reverse();
    return all.flatMap(({ who, does, draws = does }) =>
      draws === undefined ? [] : [{ who, does: draws }],
    );
  }
  /** An agent's hand says something else now. An empty one says that it has gone. */
  hear(who: Who, hand: Hand): void {
    if (who.isAgent) {
      const isGone = Object.keys(hand).length === 0;
      this.put(who, doesNow(hand), isGone ? undefined : this.all.get(keyOf(who))?.draws);
    }
  }
  drew({ by, changes }: Stroke): void {
    const pages = pagesIn(changes);
    if (by.isAgent && pages.length > 0) {
      this.put(by, this.all.get(keyOf(by))?.does, `is drawing ${sayAll(pages)}`);
    }
  }
  /** After a while, there's one thing less to say. */
  private put(who: Who, does: string | undefined, draws: string | undefined): void {
    const { all, onChange } = this;
    const key = keyOf(who);
    clearTimeout(all.get(key)?.timer);
    all.delete(key);
    if (does !== undefined || draws !== undefined) {
      const isDrawing = draws !== undefined;
      const next = (): void => this.put(who, isDrawing ? does : undefined, undefined);
      const timer = window.setTimeout(next, isDrawing ? DRAWS : QUIET);
      all.set(key, { who, does, draws, timer });
    }
    onChange();
  }
  close(): void {
    this.all.forEach(({ timer }) => clearTimeout(timer));
  }
}
function doesNow({ does, box }: Hand): string | undefined {
  const what = box === undefined ? "the board" : nameIn(box);
  return does === "thinks" ? "is thinking" : does === "looks" ? `is looking at ${what}` : undefined;
}
const sayAll = (names: readonly string[]): string =>
  names.length > 2 ? `${names.length} pages` : names.join(" and ");
