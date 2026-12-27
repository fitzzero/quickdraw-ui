// The arrows that somebody else has just drawn. With many pages, one only sees those of the page one is on. So
// nobody would see what has happened. These show for a while, wherever they are, and then they fade out.
import type { Follow } from "#board/strokes";
import { arrowsIn, keyOf } from "#board/whereabouts";
import type { Stroke } from "#board/wire";
import { arrowNow } from "#bones/address";

/** So long one sees them at most, and so long they take to go, in milliseconds. */
const [LONG, FADES] = [8000, 300];

/** What one stroke has drawn. */
interface Drawn {
  readonly by: string;
  names: readonly string[];
  readonly timer: number;
  /** They are about to go. */
  isOver: boolean;
  /** How much of them one still sees: 1 is all, and with 0 they are gone. */
  share: number;
}
export class Fresh {
  private all: readonly Drawn[] = [];
  private readonly wake: () => void;

  constructor(wake: () => void) {
    this.wake = wake;
  }
  /** Somebody else has drawn, and it's on the board. Whatever they drew before that goes now. */
  drew({ by, changes }: Pick<Stroke, "by" | "changes">): void {
    const [key, names] = [keyOf(by), arrowsIn(changes)];
    this.all.filter((one) => one.by === key).forEach((one) => this.end(one));
    if (names.length > 0) {
      const timer = window.setTimeout(() => this.end(drawn), LONG);
      const drawn: Drawn = { by: key, names, timer, isOver: false, share: 1 };
      this.all = [...this.all, drawn];
      this.wake();
    }
  }
  private end(one: Drawn): void {
    clearTimeout(one.timer);
    one.isOver = true;
    this.wake();
  }
  follow(to: Follow): void {
    for (const one of this.all) {
      one.names = one.names.map((name) => arrowNow(name, to));
    }
  }
  /** How much one sees of this arrow, only because it's new. */
  shareOf(name: string): number {
    return this.all.reduce(
      (most, { names, share }) => (names.includes(name) ? Math.max(most, share) : most),
      0,
    );
  }
  /** One moment later. Says whether some of them are still on their way out. */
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
