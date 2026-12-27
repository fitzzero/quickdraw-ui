// Looks for the place of something that a hand is about to make, a bit at a time. On a full page it takes longer than a
// hand wants to wait, so it goes on with the next picture.
import { type Landing, type Last, Search } from "#board/land";
import type { Laid } from "#board/lay";
import { bestAt } from "#board/pressed";
import type { Pull } from "#board/reading";
import { between, type Point, type Rect } from "#board/rect";
import { asThing, type Thing } from "#board/thing";
import { type Choice, choiceOf } from "#web/board/choice";

/** What a hand has pulled, or the point where it would only press. */
export interface Wanted {
  readonly pull: Pull;
  readonly at?: Point;
}
export class Finder {
  /** All places that there are for it, the best one first. */
  private landings: readonly Landing[] = [];
  private readonly laid: Laid;
  private readonly thing: Thing;
  private readonly last: Last | undefined;
  private search: Search | undefined;
  private wanted: Wanted | undefined;
  private lastFound: Landing | "none" | undefined;

  /** `laid` is the page as it was when the hand came. Otherwise boxes that make room would change the answer. */
  constructor(laid: Laid, thing?: Thing, last?: Last) {
    [this.laid, this.thing, this.last] = [laid, thing, last];
  }
  /** It isn't done yet. */
  get isBusy(): boolean {
    return this.search !== undefined;
  }
  /** What the hand had pulled for the last answer. It can have gone on meanwhile. */
  get pulled(): Rect {
    const { from, to } = this.wanted?.pull ?? { from: [0, 0], to: [0, 0] };
    return between(from, to);
  }
  /** Goes on until then, and first with what it's still looking for. Nothing comes back before it's done. */
  find(wanted: Wanted, until: number): Landing | "none" | undefined {
    if (!this.search) {
      if (this.lastFound && isSameWanted(this.wanted, wanted)) {
        return this.lastFound;
      }
      this.wanted = wanted;
      this.lastFound = undefined;
      this.search = new Search(this.laid, wanted.pull, { name: "Box" }, this.last);
    }
    const landings = this.search.go(() => performance.now() > until);
    if (!landings) {
      return undefined;
    }
    this.search = undefined;
    const { at } = this.wanted ?? wanted;
    const best = at ? bestAt(this.laid, at, landings) : landings[0];
    const made = best && asThing(this.laid, best, this.thing, at);
    this.landings = made ? [made, ...landings.filter((one) => one !== best)] : [];
    this.lastFound = made ?? "none";
    return this.lastFound;
  }
  /** For whoever wants it somewhere else. There it's the same thing. `made` is what has come of it here. */
  choiceFor(box: string, made: Pick<Landing, "changes" | "box">): Choice {
    const { laid, thing, landings } = this;
    const choice = choiceOf(box, landings);
    const all = choice.landings.map((one, k) =>
      k === 0 ? { ...one, changes: made.changes, box: made.box } : asThing(laid, one, thing),
    );
    return { ...choice, landings: all };
  }
}
const isSamePoint = (one: Point | undefined, two: Point | undefined): boolean =>
  one?.[0] === two?.[0] && one?.[1] === two?.[1];
const isSameWanted = (one: Wanted | undefined, { pull, at }: Wanted): boolean =>
  one !== undefined &&
  one.pull.slack === pull.slack &&
  isSamePoint(one.pull.from, pull.from) &&
  isSamePoint(one.pull.to, pull.to) &&
  isSamePoint(one.at, at);
