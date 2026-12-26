// What this window does to the drawing, stroke by stroke, and what comes back from others. Its own strokes
// show at once. The wire gets them one after another.
import { Copy } from "#board/copy";
import type { Beside, Wire } from "#board/wire";
import type { Change } from "#bones/act";

/** Whoever shows the board. */
export interface Ears {
  /** Something looks different now. */
  readonly wake: () => void;
  /** Something else is selected, or the drawing is another one. */
  readonly refresh: () => void;
  /** Somebody has to read this. */
  readonly say: (what: string) => void;
}
export type Moved = ReadonlyMap<string, string>;

export class Strokes {
  readonly copy = new Copy(`p${Math.random().toString(36).slice(2, 8)}`);
  private readonly wire: Wire;
  private readonly ears: Ears;
  /** The drawing is another one, and these boxes have other addresses. */
  private readonly settle: (moved?: Moved) => void;

  constructor(wire: Wire, ears: Ears, settle: (moved?: Moved) => void) {
    [this.wire, this.ears, this.settle] = [wire, ears, settle];
  }
  /** Begins to listen. What comes back ends that. */
  open(): () => void {
    return this.wire.follow((item) => {
      this.say("text" in item ? this.copy.open(item) : this.copy.hear(item));
      this.settle();
    });
  }
  private say(what: string | undefined): void {
    if (what !== undefined) {
      this.ears.say(what);
    }
  }
  /** Does something that can be taken back. Says whether all of it could be done. */
  make(changes: readonly Change[], beside?: Beside): boolean {
    const { wrong, moved } = this.copy.make(changes, beside);
    this.say(wrong[0]?.what);
    this.settle(moved);
    this.send();
    return wrong.length === 0;
  }
  undo(isRedo: boolean): void {
    const { did, stays } = this.copy.undo(isRedo);
    if (stays.length > 0) {
      this.say(`Stays, because somebody has worked on it since: ${stays.join(", ")}`);
    } else if (!did) {
      this.say(isRedo ? "There is nothing to do again." : "There is nothing to take back.");
    }
    this.settle();
    this.send();
  }
  private send(): void {
    const sent = this.copy.next();
    if (sent) {
      void this.wire.send(sent).then((reply) => {
        this.say(this.copy.ack(sent.id, reply));
        this.settle();
        this.send();
      });
    }
  }
}
