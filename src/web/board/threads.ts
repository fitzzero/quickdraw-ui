// What people and agents say to each other, beside the drawing. One opens it at the upper right, or with "/". While
// somebody writes there, a press on a box means that box, and the thread that is open has a pin at each of its boxes.
import type { Hand, Stroke, Talk, Who, Wire } from "#board/wire";
import { Corner } from "#web/board/corner";
import type { Panel } from "#web/board/panel";
import { type Pinned, Pins } from "#web/board/pins";
import { keepInSight, lookAtAny, lookAtBox } from "#web/board/sight";
import { EDGE, NARROW } from "#web/board/style";
import type { Surface, Talking } from "#web/board/surface";
import { Talks } from "#web/board/talks";
import { questionOf } from "#web/board/thread-list";
import { ThreadPanel } from "#web/board/thread-panel";

/** How much of the window the panel covers: at its right on a desk, and from below on a phone. */
export interface Covered {
  readonly right: number;
  readonly bottom: number;
}
const NOTHING: Covered = { right: 0, bottom: 0 };
/** On a phone, the panel takes this share of what one sees: without a keyboard, and with one. */
const [HALF, ABOVE] = [0.5, 0.58];

export interface Around {
  readonly surface: Surface;
  readonly panel: Panel;
  /** The color of somebody's name. */
  readonly colorOf: (who: Who) => string;
  /** The panel covers something else now. */
  readonly onRoom: () => void;
}
export class Threads implements Talking {
  covered = NOTHING;
  readonly pins: Pins;
  readonly corner: Corner;
  readonly view: ThreadPanel;
  private readonly surface: Surface;
  private readonly board: Panel;
  private readonly onRoom: () => void;
  private readonly talks: Talks;
  private isOpen = false;
  /** An agent asks something in this thread, and one reads that at the corner. */
  private asked: string | undefined;
  /** The thread that was open when somebody closed the panel. */
  private last: string | undefined;
  /** What was selected on the board when somebody came back from the panel. */
  private before: string | undefined;

  constructor(
    wire: Pick<Wire, "page"> & { readonly talk: Talk },
    { surface, panel, colorOf, onRoom }: Around,
    signal: AbortSignal,
  ) {
    [this.surface, this.board, this.onRoom] = [surface, panel, onRoom];
    this.pins = new Pins(surface, panel.canvas, (pinned) => this.press(pinned));
    this.corner = new Corner((isByHand) => this.turn(isByHand));
    this.view = new ThreadPanel({
      colorOf: (who) => (this.talks.isMe(who) ? "var(--ink)" : colorOf(who)),
      open: (thread, isByHand) => this.open(thread, isByHand),
      back: (isByHand) => this.open(undefined, isByHand),
      close: () => this.close(),
      leave: () => this.leave(),
      rename: (title) => void this.change({ title }),
      finish: (isDone) => void this.change({ isDone }),
      write: (says) => {
        this.talks.write({ says });
        this.refresh();
      },
      drop: (path) => this.turnPin(path),
      send: () => this.talks.send(),
      again: (word) => this.talks.again(word),
      focus: () => this.refresh(),
      look: (path) => lookAtBox(surface, path),
      hover: (path) => surface.hover(path),
    });
    this.talks = new Talks(wire, {
      has: (path) => surface.has(path),
      // The first threads can come while all of this is still being made.
      change: () => this.refresh(),
      asks: (thread) => {
        if (!this.isOpen) {
          this.asked = thread.id;
          this.corner.ask(questionOf(thread), () => this.open(thread.id, false));
        }
      },
    });
    surface.talk = this;
    this.listen(signal);
    this.refresh();
  }
  private listen(signal: AbortSignal): void {
    const { board, canvas } = this.board;
    // It's ahead of the board's own keys, because "/" would be the first letter of a name there.
    board.addEventListener("keydown", (event) => this.key(event), { signal, capture: true });
    // Whoever has just come has nothing in the focus yet. An app can have this key for something else.
    window.addEventListener(
      "keydown",
      (event) => {
        if (document.activeElement === document.body && !event.defaultPrevented) {
          this.slash(event);
        }
      },
      { signal },
    );
    // The focus stays in the field, and so does a phone's keyboard. And after a finger, the browser makes up a press of
    // a mouse. That one would hit the pin which has just come below it.
    for (const name of ["mousedown", "touchend"] as const) {
      canvas.addEventListener(name, (event) => this.isWriting && event.preventDefault(), {
        ...{ signal, passive: false },
      });
    }
    document.addEventListener("visibilitychange", () => this.refresh(), { signal });
  }

  // --- what one sees

  /** Something about the threads is different now, or about the boxes. */
  refresh(): void {
    const { talks, view, corner, pins, surface, isOpen } = this;
    if (!talks) {
      return;
    }
    if (isOpen && document.visibilityState === "visible") {
      talks.read();
    }
    if (this.asked !== undefined && !talks.isWaiting(this.asked)) {
      // Somebody else has answered.
      this.asked = undefined;
      corner.hush();
    }
    corner.show(
      talks.all.reduce((sum, one) => sum + talks.newIn(one), 0),
      isOpen,
    );
    if (isOpen) {
      view.show(talks, surface.canDraw);
    }
    pins.show(isOpen ? this.pinned : []);
  }
  /** Something else is selected, or a hand draws. */
  check(): void {
    if (this.surface.act?.tells && this.isWriting) {
      // Whoever draws a box types its name after that.
      this.focusBoard();
    }
    this.refresh();
  }
  /** The boxes that the open thread points at, and those that the next word does. */
  private get pinned(): readonly Pinned[] {
    const { thread, draft, words } = this.talks;
    const counted = (thread?.pins ?? []).flatMap(({ n, on }) =>
      on === undefined ? [] : [{ n, on, isNext: draft.on.includes(on) }],
    );
    // Those on their way have no numbers yet either.
    const others = new Set([...words.flatMap(({ on }) => on), ...draft.on]);
    return [
      ...counted,
      ...[...others]
        .filter((path) => !counted.some(({ on }) => on === path))
        .map((on) => ({ on, isNext: true })),
    ];
  }
  /** Right before a picture. */
  place(): void {
    this.fit();
    this.pins.place();
  }
  /** On a phone, the panel stands above the keyboard, and never covers more than a part of what one sees. */
  private fit(): void {
    const { isOpen, board, view } = this;
    const { clientWidth, clientHeight } = board.board;
    let covered = NOTHING;
    if (isOpen && clientWidth < NARROW) {
      const { seen } = board;
      const high = Math.round(Math.min(clientHeight * HALF, seen * ABOVE));
      const low = Math.max(0, Math.round(clientHeight - seen));
      view.element.style.setProperty("--high", `${high}px`);
      view.element.style.setProperty("--low", `${low}px`);
      // Without a keyboard, there can be a bar of the phone itself.
      view.element.style.setProperty("--rim", low > 0 ? "0px" : "env(safe-area-inset-bottom)");
      covered = { right: 0, bottom: high + low };
    } else if (isOpen) {
      covered = { right: view.element.offsetWidth + EDGE, bottom: 0 };
    }
    if (covered.right !== this.covered.right || covered.bottom !== this.covered.bottom) {
      this.covered = covered;
      this.onRoom();
      if (this.isWriting) {
        keepInSight(this.surface, this.talks.draft.on.at(-1));
      }
    }
  }

  // --- open and closed

  private turn(isByHand: boolean): void {
    const { talks, last } = this;
    if (this.isOpen) {
      this.close();
      return;
    }
    const news = talks.all.filter((one) => talks.newIn(one) > 0);
    const isLastThere = talks.all.some(({ id, isDone }) => id === last && !isDone);
    // Whatever is new comes first. Otherwise one goes on where one was.
    const [first] = news;
    const none = news.length === 0 && isLastThere ? last : undefined;
    this.open(news.length === 1 ? first?.id : none, isByHand);
  }
  /** Without a thread, one sees all of them. */
  private open(thread: string | undefined, isByHand: boolean): void {
    const { talks, surface } = this;
    talks.open(thread);
    this.show(true);
    lookAtAny(
      surface,
      this.pinned.map(({ on }) => on),
    );
    if (isByHand) {
      this.view.take();
    } else {
      this.view.field.focus();
    }
  }
  private show(isOpen: boolean): void {
    this.isOpen = isOpen;
    this.view.element.hidden = !isOpen;
    this.corner.hush();
    this.refresh();
    this.fit();
    this.surface.ears.wake();
  }
  private close(): void {
    const { talks } = this;
    this.leave();
    this.last = talks.at;
    talks.open();
    this.show(false);
  }
  /** The keys belong to the board again. What somebody has written so far stays there. */
  private leave(): void {
    this.focusBoard();
    this.before = this.surface.selected;
  }
  private focusBoard(): void {
    this.board.board.focus({ preventScroll: true });
  }
  get hasFocus(): boolean {
    return this.view.element.contains(this.board.focused);
  }

  // --- writing, and pointing at boxes

  get isWriting(): boolean {
    return this.view.field.hasFocus;
  }
  begin(on: string): void {
    this.talks.open();
    this.write(on);
  }
  /** Into the thread that is open, or else into a new one. */
  private write(on: string | undefined): void {
    const { talks, view, surface } = this;
    if (on !== undefined) {
      talks.point(on, true);
    }
    this.show(true);
    // It has to come before the press is over, or an iPhone opens no keyboard.
    view.field.focus();
    keepInSight(surface, on);
  }
  point(path: string | undefined): boolean {
    if (!this.isWriting) {
      return false;
    }
    if (path === undefined) {
      this.focusBoard();
      return false;
    }
    this.turnPin(path);
    return true;
  }
  private turnPin(path: string): void {
    this.talks.point(path);
    this.refresh();
  }
  /** A press on a pin on the board. */
  private press({ n, on }: Pinned): void {
    if (n === undefined) {
      this.turnPin(on);
    } else {
      this.view.words.find(n, this.talks.words);
    }
  }
  private async change(to: Parameters<Talk["change"]>[1]): Promise<void> {
    const { talks, board } = this;
    const hasArrived = await talks.change(to);
    if (!hasArrived) {
      board.say("That hasn't arrived. Try again in a moment.");
    } else if (to.isDone) {
      // It's in the list, at the end.
      this.open(undefined, true);
    }
    this.refresh();
  }

  // --- keys

  private key(event: KeyboardEvent): void {
    const { surface, board, isOpen, before } = this;
    if (event.key !== "Escape") {
      this.slash(event);
      return;
    }
    const isElsewhere = surface.act !== undefined || board.bar.isOpen || this.isTyping;
    // Whoever has selected something since then means that first.
    const isPicked = surface.selected !== undefined && surface.selected !== before;
    if (isOpen && !this.hasFocus && !isElsewhere && !isPicked) {
      this.close();
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  private slash(event: KeyboardEvent): void {
    const { key, ctrlKey, metaKey, altKey } = event;
    const { surface, talks, isOpen } = this;
    if (key !== "/" || ctrlKey || metaKey || altKey || this.isTyping || surface.act) {
      return;
    }
    if (!isOpen) {
      talks.open();
    }
    this.write(surface.picked);
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  /** Somebody types a name, a title or a word. */
  private get isTyping(): boolean {
    return this.board.focused?.matches("textarea, input") === true;
  }

  // --- what others do

  hand(by: Who, hand: Hand): void {
    this.talks.hand(by, hand);
  }
  drew(stroke: Stroke): void {
    this.talks.drew(stroke);
  }
  /** Boxes can have other addresses now. */
  follow(to: (path: string) => string): void {
    this.talks.follow(to);
    this.before = this.before === undefined ? undefined : to(this.before);
  }
  end(): void {
    this.talks.close();
    this.corner.hush();
  }
}
