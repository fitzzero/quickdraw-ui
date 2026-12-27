// Somebody else has drawn something in a state that one doesn't look at. So nobody would see it, and the word for that state
// lights up for a moment.
import { now } from "#board/follow";
import { ownMoveOf } from "#board/since";
import { hiddenBy, type Turned } from "#board/states";
import type { Follow } from "#board/strokes";
import type { Stroke, Who } from "#board/wire";
import type { Change } from "#bones/act";
import { join } from "#bones/address";
import type { Surface } from "#web/board/surface";

/** So long it's there, and so long it takes to go, in milliseconds. */
const [LONG, FADES] = [3000, 400];

interface Lit extends Turned {
  path: string;
  readonly by: Who;
  readonly timer: number;
  /** It's about to go. */
  isOver: boolean;
  /** How much of it one still sees: 1 is all, and with 0 it's gone. */
  share: number;
}
export class Unseen {
  private all: readonly Lit[] = [];
  private readonly surface: Surface;

  constructor(surface: Surface, colorOf: (by: Who) => number) {
    this.surface = surface;
    surface.news = () => this.all.map((one) => ({ ...one, color: colorOf(one.by) }));
  }
  /** It's on the board already. */
  drew({ by, changes }: Pick<Stroke, "by" | "changes">): void {
    const { copy, states, ears } = this.surface;
    for (const path of touchedBy(changes)) {
      const hidden = hiddenBy(copy.shown, states, path);
      if (hidden) {
        this.end(hidden);
        const timer = window.setTimeout(() => {
          lit.isOver = true;
          ears.wake();
        }, LONG);
        const lit: Lit = { ...hidden, by, timer, isOver: false, share: 1 };
        this.all = [...this.all, lit];
        ears.wake();
      }
    }
  }
  /** There is something newer in the same state. So that one lights up, and not both. */
  private end({ path, to }: Turned): void {
    const isIt = (one: Lit): boolean => one.path === path && one.to === to;
    this.all.filter(isIt).forEach(({ timer }) => clearTimeout(timer));
    this.all = this.all.filter((one) => !isIt(one));
  }
  follow(to: Follow): void {
    for (const one of this.all) {
      one.path = to(one.path);
    }
  }
  /** One moment later. Says whether some of it is still on its way out. */
  step(milliseconds: number): boolean {
    for (const one of this.all) {
      one.share -= one.isOver ? milliseconds / FADES : 0;
    }
    // Nobody sees the last rest of it.
    this.all = this.all.filter(({ share }) => share > 0.01);
    return this.all.some(({ isOver }) => isOver);
  }
  close(): void {
    this.all.forEach(({ timer }) => clearTimeout(timer));
  }
}
/** The boxes that a stroke is about, by the addresses that they have after it. */
function touchedBy(changes: readonly Change[]): readonly string[] {
  let paths: readonly string[] = [];
  for (const done of changes) {
    const moved = ownMoveOf({ says: "", done, back: [] });
    paths = paths.map((path) => now(path, moved));
    if (done.do === "add") {
      paths = [...paths, join(done.into ?? "", done.box.name)];
    } else if (done.do === "set" || done.do === "move" || done.do === "rename") {
      paths = [...paths, now(done.box, moved)];
    }
  }
  return paths;
}
