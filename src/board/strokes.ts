// What this open page does to the drawing, stroke by stroke, and what comes back from others. Its own strokes
// show at once. The wire gets one after another. When the line breaks on the way, the same stroke goes again
// once the whole board has come again, and the server knows it by its number. So it's never there twice.
import type { Change } from "#bones/act";
import { Copy } from "#board/copy";
import { type Moved, now } from "#board/follow";
import { isAboutGone } from "#board/sync";
import type { Beside, Sent, Start, Stroke, Wire } from "#board/wire";

/** Where a box is now, by where it was a moment ago. */
export type Follow = (path: string) => string;
/** Whoever shows the board. */
export interface Shown {
  /** The drawing is another one now, and boxes can have other addresses. */
  readonly settle: (to: Follow) => void;
  /** Somebody has to read this. */
  readonly say: (what: string) => void;
}
type Reply = Awaited<ReturnType<Wire["send"]>>;
const NOBODY: Moved = new Map();

export class Strokes {
  readonly copy: Copy;
  private readonly wire: Wire;
  private readonly shown: Shown;
  /** The board has come, and since then no stroke got lost on its way. Only then another one may go. */
  private isOpen = false;
  /** Counts what went out, and how often the whole board came. An answer from before that is too late. */
  private turn = 0;
  private isSending = false;

  constructor(wire: Wire, shown: Shown) {
    [this.wire, this.shown] = [wire, shown];
    this.copy = new Copy(wire.page);
  }
  /**
   * Nobody knows whether the last stroke has arrived, or the board hasn't come at all yet. What somebody draws
   * meanwhile stays here.
   */
  get isWaiting(): boolean {
    return !this.isOpen;
  }

  /** Begins to listen. What comes back ends that. */
  open(): () => void {
    return this.wire.follow((item) => this.hear(item));
  }
  private hear(item: Start | Stroke): void {
    const { copy } = this;
    if ("text" in item) {
      this.say(copy.open(item));
      // Whatever was on its way has either come along with the board, or it goes again.
      [this.isOpen, this.isSending] = [true, false];
      this.turn += 1;
    } else {
      this.say(copy.hear(item));
    }
    this.settle();
  }
  /** Does something that can be taken back. Says whether all of it could be done. */
  make(changes: readonly Change[], beside?: Beside): boolean {
    const { wrong, moved } = this.copy.make(changes, beside);
    this.say(wrong[0]?.what);
    this.settleOwn(moved);
    return wrong.length === 0;
  }
  undo(isRedo: boolean): void {
    const { did, stays, moved } = this.copy.undo(isRedo);
    if (stays.length > 0) {
      this.say(`Stays, because somebody has worked on it since: ${stays.join(", ")}`);
    } else if (!did) {
      this.say(isRedo ? "There is nothing to do again." : "There is nothing to take back.");
    }
    this.settleOwn(moved);
  }

  private say(what: string | undefined): void {
    if (what !== undefined) {
      this.shown.say(what);
    }
  }
  private settleOwn(moved: Moved = NOBODY): void {
    this.shown.settle((path) => now(path, moved));
    void this.send();
  }
  private settle(): void {
    this.shown.settle((path) => this.copy.whereNow(path));
    void this.send();
  }
  /** Sends what waits, one stroke at a time. */
  private async send(): Promise<void> {
    const { copy, wire } = this;
    const sent = this.isOpen && !this.isSending ? (copy.retry() ?? copy.next()) : undefined;
    if (!sent) {
      return;
    }
    this.isSending = true;
    this.turn += 1;
    const { turn } = this;
    let reply: Reply | undefined;
    try {
      reply = await wire.send(sent);
    } catch {
      // Nobody knows whether it has arrived. The whole board says that, once the line is back.
    }
    if (turn !== this.turn) {
      return;
    }
    this.isSending = false;
    if (reply) {
      this.answer(sent, reply);
    } else {
      this.isOpen = false;
      this.settleOwn();
    }
  }
  private answer({ id }: Sent, reply: Reply): void {
    const why = this.copy.ack(id, reply);
    // Nobody has to hear that a name was taken: the box gets the next one. And one sees when a box is gone.
    const other = reply.isTaken ? undefined : reply.wrong.find((what) => !isAboutGone(what));
    this.say(why ?? other);
    this.settle();
  }
}
