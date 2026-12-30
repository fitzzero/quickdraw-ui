// A page while somebody tries it. The trial knows what they have done, the player shows it, and this holds the two together:
// after each step the page is right before the event is over, and has the room that it needs.
import type { Filled } from "#draw/fill";
import { type Page, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { later } from "#twin/later";
import { type Follow, Trial } from "#twin/trial";
import type { TryOptions } from "#web/try";
import { play, type Playing, type ShowOptions } from "#web/start";
import { Room } from "#web/try/long";
import { Places } from "#web/try/places";
import { Shell } from "#web/try/shell";

type Frame = Shell["frame"];
/** `to` says that somebody else has changed the drawing. Without it, whoever tries the page has done something. */
type Change = Pick<ShowOptions, "to">;
/** Boxes that share the rest also share what the page gets more. So once isn't always enough. */
const ROUNDS = 6;
/** Whatever somebody does in here is only for the page, and not for the board around it. */
const OWN = ["keyup", "copy", "cut", "paste"] as const;
const isTyping = (target: EventTarget | null): target is HTMLElement =>
  target instanceof HTMLElement && target.matches("input,textarea,select");
const usesKey = ({ key, target, defaultPrevented }: KeyboardEvent): boolean =>
  defaultPrevented ||
  (key !== "Escape" && isTyping(target)) ||
  ((key === "Enter" || key === " ") &&
    target instanceof Element &&
    Boolean(target.closest("button,a")));

export class TriedPage {
  private readonly onLeave: (() => void) | undefined;
  private readonly leastOf: TryOptions["leastOf"];
  private readonly over = new AbortController();
  private readonly trial: Trial;
  private readonly shell: Shell;
  private readonly playing: Playing;
  private readonly watcher = new ResizeObserver(() => this.settle());
  private skin: Skin;
  /** What the page shows. */
  private shown: Filled;
  /** All its boxes. They are the same ones for as long as nobody changes the drawing. */
  private page: Page;
  private readonly places = new Places();
  /** So many pages one had come through at that time. */
  private depth: number;
  /** How high a field was after the last letter that somebody has typed there. */
  private readonly highs = new WeakMap<Element, number>();

  constructor(
    home: HTMLElement,
    {
      tree,
      page,
      open,
      skin,
      stateOf,
      isFilled,
      leastOf,
      from,
      cover,
      onThere,
      onLeave,
    }: TryOptions,
  ) {
    const { signal } = this.over;
    [this.skin, this.onLeave, this.leastOf] = [skin, onLeave, leastOf];
    this.shell = new Shell(home, { skin, cover: cover?.top }, onLeave, signal);
    const { edge, frame, root } = this.shell;
    const onSay = (what: string): void => edge.say(what);
    const onChange = (): void => this.draw(this.trial.filled());
    this.trial = new Trial({ tree, page, open, stateOf, isFilled, onSay, onChange });
    this.shown = this.trial.filled();
    this.depth = this.trial.depth;
    this.page = this.pageOf(this.shown);
    this.hold();
    this.playing = play(frame.page, this.shown, { skin, isPlain: true });
    this.settle();
    this.offer();
    // A key goes to whatever has the focus. So that's on the page from the beginning, and the player says where.
    frame.page.tabIndex = -1;
    frame.page.focus({ preventScroll: true });
    this.playing.show(this.shown, { at: "start" });
    this.listen(root, signal);
    this.watcher.observe(frame.room);
    void frame.move(from).then(() => {
      if (!signal.aborted) {
        onThere?.();
        this.playing.setPlain(false);
      }
    });
  }
  get at(): string {
    return this.trial.at;
  }
  private get frame(): Frame {
    return this.shell.frame;
  }

  // --- what one sees

  private pageOf({ drawing, screen }: Filled): Page {
    return prepare(drawing, screen, this.skin);
  }
  /** Shows what the trial says by now. */
  private draw(next: Filled, { to }: Change = {}): void {
    const { trial, shown, places, playing, depth } = this;
    const isOther = next.screen !== (to?.(shown.screen) ?? shown.screen);
    if (isOther) {
      places.keep(shown.screen, playing.place());
    }
    // Whoever goes back to a page is where they were. All others begin at its start.
    const at = isOther && trial.depth < depth ? places.on(next.screen) : undefined;
    this.take(next, { to, at });
    this.settle(to ? "changed" : isOther ? "other" : "same");
    this.depth = trial.depth;
    this.offer();
  }
  private take(next: Filled, how?: ShowOptions): void {
    const { shown } = this;
    this.shown = next;
    if (next.drawing !== shown.drawing || next.screen !== shown.screen) {
      this.page = this.pageOf(next);
    }
    this.playing.show(next, how);
  }
  private get views(): readonly Element[] {
    return [...this.frame.page.querySelectorAll(".v,.w")];
  }
  private offer(): void {
    const { shell, trial, shown } = this;
    shell.edge.offer(trial.looks, later(shown.drawing, shown.screen));
  }
  private hold(): void {
    const [first] = this.page.cells;
    if (first) {
      this.frame.hold(first.box, this.leastOf?.(first.box.name));
    }
  }
  /**
   * Gives the page its room. Whatever still doesn't fit into the window scrolls from now on. It can be another page now, or
   * the same one after somebody has pressed something, or after the drawing or the window has changed.
   */
  private settle(now: "other" | "same" | "changed" = "changed"): void {
    const { frame, trial, views, shell } = this;
    this.hold();
    const room = new Room(this.shown.drawing, this.page, frame.page);
    let long = room.below;
    for (let k = 0; k < ROUNDS && long.by > 0 && frame.grow(long.by); k++) {
      long = room.below;
    }
    const boxes = [...long.all, ...room.onTop];
    if (boxes.length === 0) {
      return;
    }
    trial.lengthen(boxes);
    this.take(trial.filled());
    const { activeElement: focused } = shell.root;
    if (now === "same") {
      // One begins at the top of what has just opened. Chrome would begin at what has the focus in there.
      for (const view of this.views.filter((one) => !views.includes(one))) {
        view.scrollTop = 0;
      }
    } else if (now === "changed" && isTyping(focused)) {
      // The keyboard of a phone may have come up. One still sees where one types.
      focused.scrollIntoView({ block: "nearest" });
    }
  }

  // --- from outside

  show(tree: TryOptions["tree"], to: Follow = (path) => path): boolean {
    const { trial, shown } = this;
    const isThere = trial.show(tree, to);
    if (isThere) {
      this.places.follow(to);
      const next = trial.filled();
      // Mostly somebody has changed something elsewhere.
      if (next.screen !== shown.screen || next.drawing !== shown.drawing) {
        this.draw(next, { to });
      }
    }
    return isThere;
  }
  wear(skin: Skin): void {
    this.skin = skin;
    this.shell.paint(skin);
    this.playing.wear(skin);
  }
  async close(find?: () => Promise<Parameters<Frame["move"]>[0]>): Promise<void> {
    if (this.over.signal.aborted) {
      return;
    }
    this.over.abort();
    this.watcher.disconnect();
    this.playing.close();
    const { host, edge, frame } = this.shell;
    edge.end();
    host.inert = true;
    if (find) {
      await frame.move(await find(), true);
    }
    host.remove();
  }

  // --- around the page

  private listen(root: ShadowRoot, signal: AbortSignal): void {
    const { edge, frame } = this.shell;
    const on = (name: string, then: (event: Event) => void, capture = false): void =>
      root.addEventListener(name, then, { capture, signal });
    // A field can get higher with what somebody writes. By now it is, because the player has heard of it before.
    frame.page.addEventListener("input", ({ target }) => this.grow(target), { signal });
    on("keydown", (event) => this.key(event as KeyboardEvent));
    // Nothing may have the focus. Then a key goes to the whole document, and the player has seen it before.
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.target === document.body) {
          this.key(event);
        }
      },
      { signal },
    );
    const keep = (event: Event): void => {
      if (this.onLeave || isTyping(event.target)) {
        event.stopPropagation();
      }
    };
    const stay = (event: Event): void => {
      if (event.target instanceof Element && event.target.closest("a")) {
        event.preventDefault();
      }
    };
    const hush = (): void => edge.hush();
    for (const name of OWN) {
      on(name, keep);
    }
    // An arrow says where a link leads. A browser would go to the top of the board.
    for (const name of ["click", "auxclick"]) {
      on(name, stay);
    }
    for (const name of ["pointerdown", "click"]) {
      on(name, hush, true);
    }
    on(
      "keydown",
      (event) => {
        if ((event as KeyboardEvent).key === "Enter") {
          edge.hush();
        }
      },
      true,
    );
    this.frame.room.addEventListener("pointerdown", () => edge.shut(), { signal });
  }
  private grow(field: EventTarget | null): void {
    if (field instanceof HTMLTextAreaElement && this.highs.get(field) !== field.offsetHeight) {
      this.highs.set(field, field.offsetHeight);
      this.settle();
      // All of it stays in sight, and so does the button beside it. A browser only cares about the line with the cursor.
      field.scrollIntoView({ block: "nearest" });
    }
  }
  /** Escape closes what is in front first. Without a board, unused keys still reach the page around this one. */
  private key(event: KeyboardEvent): void {
    const isBoard = this.onLeave !== undefined;
    // It can also end a word that somebody puts together out of several keys. Safari says so by a number.
    const isWord = event.isComposing || event.keyCode === 229;
    let isUsed = event.defaultPrevented;
    if (event.key === "Escape" && !isUsed && !isWord) {
      const wasOpen = this.shell.edge.shut();
      isUsed = wasOpen || isBoard;
      if (isUsed) {
        event.preventDefault();
      }
      if (!wasOpen) {
        this.onLeave?.();
      }
    }
    if (isBoard || isUsed || usesKey(event)) {
      event.stopImmediatePropagation();
    }
  }
}
