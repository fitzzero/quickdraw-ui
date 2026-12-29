// What this open page does to the drawing, stroke by stroke, and what comes back from others. Its own strokes
// show at once. The wire gets one after another. When the line breaks on the way, the same stroke goes again
// once the whole board has come again, and the server knows it by its number. So it's never there twice.
import { type Change, isKnown } from "#bones/act";
import { change } from "#bones/change";
import { wrongMake } from "#board/check";
import { Copy } from "#board/copy";
import { type Moved, now } from "#board/follow";
import { type Newer, whyOld } from "#board/stored";
import { isAboutGone } from "#board/sync";
import type { Answer, Beside, Sent, Start, Stroke, Wire } from "#board/wire";

/** Where a box is now, by where it was a moment ago. */
export type Follow = (path: string) => string;
/** Whoever shows the board. */
export interface Shown {
  /** The drawing is another one now, and boxes can have other addresses. */
  readonly settle: (to: Follow) => void;
  /** Somebody has to read this. */
  readonly say: (what: string) => void;
}
const NOBODY: Moved = new Map();
/** Over the same line, a newer server can say what this version doesn't know. So the others have to look like what they are. */
const isBoard = (item: object): item is Start => "text" in item && "beside" in item;
const isStroke = (item: object): item is Stroke => "changes" in item && "id" in item;

export class Strokes {
  readonly copy: Copy;
  /** Hears each stroke of somebody else, once it's in the drawing and one sees it. */
  drew: ((stroke: Stroke) => void) | undefined;
  private readonly wire: Wire;
  private readonly shown: Shown;
  /** The board has come at all. */
  hasCome = false;
  /** It has come since the last stroke got lost on its way, if one did. Only then another one may go. */
  private isOpen = false;
  /** A stroke arrived out of turn, and the whole board has been asked for again. */
  private isHealing = false;
  /** Counts what went out, and how often the whole board came. An answer from before that is too late. */
  private turn = 0;
  private isSending = false;
  private leave: (() => void) | undefined;
  /** Nobody looks at this board any more. */
  private isOver = false;

  constructor(wire: Wire, shown: Shown) {
    [this.wire, this.shown] = [wire, shown];
    this.copy = new Copy(wire.page);
  }
  /** Nobody knows whether the last stroke has arrived. What somebody draws meanwhile stays here. */
  get isWaiting(): boolean {
    return this.hasCome && !this.isOpen;
  }
  /** A newer version has written the board. So this page, or its server, can't read all of it and leaves it alone. */
  get isOld(): boolean {
    return this.copy.isOld;
  }

  /** Begins to listen. */
  open(): void {
    this.leave = this.wire.follow((item) => this.hear(Object(item)));
    this.goIfDone();
  }
  /**
   * Nobody looks at the board any more. But it goes on until all that was drawn has arrived, because whoever
   * goes away mostly does so right after the last stroke.
   */
  close(): void {
    this.isOver = true;
    this.show((path) => path);
  }
  private hear(item: Start | Stroke | Newer): void {
    const { copy } = this;
    if (isBoard(item)) {
      this.isHealing = false;
      this.say(copy.open(item));
      // Whatever was on its way has either come along with the board, or it goes again.
      [this.hasCome, this.isOpen, this.isSending] = [true, true, false];
      this.turn += 1;
    } else if ("isNewer" in item) {
      // The server is too old for the board. What waits here goes to the next one, which comes with the whole board.
      copy.isOld = true;
      [this.isOpen, this.isSending] = [false, false];
      this.turn += 1;
      this.settleOwn();
      return;
    } else if (!isStroke(item) || this.isHealing) {
      return;
    } else if (!this.hasCome || item.n > copy.n + 1 || !this.canRepeat(item)) {
      [this.isHealing, this.isOpen, this.isSending] = [true, false, false];
      this.turn += 1;
      this.leave?.();
      this.open();
      return;
    } else {
      this.say(copy.hear(item));
    }
    this.settle();
    if (isStroke(item) && item.page !== this.wire.page && !this.isOver) {
      this.drew?.(item);
    }
  }
  /**
   * Whether this version can do what somebody else has done. A page that is too old for its board looks closer, so nothing
   * gets into its drawing that it doesn't know.
   */
  private canRepeat({ n, changes, beside }: Stroke): boolean {
    const { copy } = this;
    if (!copy.isOld || n <= copy.n) {
      return changes.every(isKnown);
    }
    return (wrongMake(changes, beside) ?? change(copy.sure, changes).wrong[0]) === undefined;
  }
  /**
   * Does something that can be taken back. Says whether all of it could be done. With `whole`, it's all or
   * nothing, also when somebody else draws in the same moment.
   */
  make(
    changes: readonly Change[],
    beside?: Beside,
    whole?: true,
    seen?: ReadonlyMap<string, readonly [number, number]>,
  ): boolean {
    const { wrong, moved } = this.copy.make(changes, beside, {
      ...(whole && { whole }),
      ...(seen && { seen }),
    });
    this.say(wrong[0]?.what);
    this.settleOwn(moved);
    return wrong.length === 0;
  }
  undo(isRedo: boolean): void {
    const { did, stays, moved, why } = this.copy.undo(isRedo);
    if (why !== undefined) {
      this.say(why);
    } else if (stays.length > 0) {
      this.say(`Stays, because somebody has worked on it since: ${stays.join(", ")}`);
    } else if (!did) {
      const nothing = isRedo ? "There is nothing to do again." : "There is nothing to take back.";
      this.say(whyOld(this.copy) ?? nothing);
    }
    this.settleOwn(moved);
  }

  private say(what: string | undefined): void {
    if (what !== undefined && !this.isOver) {
      this.shown.say(what);
    }
  }
  private settleOwn(moved: Moved = NOBODY): void {
    this.show((path) => now(path, moved));
  }
  private settle(): void {
    this.show((path) => this.copy.whereNow(path));
  }
  private show(to: Follow): void {
    if (!this.isOver) {
      this.shown.settle(to);
    }
    this.goIfDone();
    void this.send();
  }
  /** Whoever doesn't look at the board any more, or is too old for it, only waits until all that was drawn has arrived. */
  private goIfDone(): void {
    const isLast = this.isOver || (this.isOld && this.isOpen);
    if (isLast && this.copy.mine.length === 0) {
      this.leave?.();
    }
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
    let reply: Answer | undefined;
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
  private answer({ id }: Sent, reply: Answer): void {
    const why = this.copy.ack(id, reply);
    // Nobody has to hear that a name was taken: the box gets the next one. And one sees when a box is gone.
    const isSeen = reply.isTaken || reply.isGone;
    const other = isSeen ? undefined : reply.wrong.find((what) => !isAboutGone(what));
    this.say(why ?? other);
    this.settle();
  }
}
