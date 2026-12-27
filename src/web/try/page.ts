// A page while somebody tries it. The trial knows what they have done, the player shows it, and this holds the two together:
// after each step the page is right before the event is over, and has the room that it needs.
import type { Filled } from "#draw/fill";
import { type Page, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { later } from "#twin/later";
import { type Follow, Trial } from "#twin/trial";
import type { Try } from "#web/try";
import { play, type Playing } from "#web/play";
import type { Frame } from "#web/try/frame";
import { Room } from "#web/try/long";
import { Shell } from "#web/try/shell";

interface Drawing {
  readonly to?: Follow;
  readonly isStep?: boolean;
}
const SAME: Follow = (path) => path;
/** Boxes that share the rest also share what the page gets more. So once isn't always enough. */
const ROUNDS = 6;
/** Whatever somebody does in here is only for the page, and not for the board or the app around it. */
const OWN = ["keyup", "copy", "cut", "paste"] as const;

export class TriedPage {
  private readonly onLeave: (() => void) | undefined;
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
  /** How far one had scrolled on each page, by its name. Whoever comes back finds it like that. */
  private scrolls = new Map<string, readonly (readonly [left: number, top: number])[]>();
  /** So many pages one had come through at that time. */
  private depth: number;

  constructor(
    home: HTMLElement,
    { tree, page, skin, stateOf, from, cover, onThere, onLeave }: Try,
  ) {
    const { signal } = this.over;
    [this.skin, this.onLeave] = [skin, onLeave];
    this.shell = new Shell(home, { skin, cover }, onLeave, signal);
    const { edge, frame, root } = this.shell;
    const onSay = (what: string): void => edge.say(what);
    const onChange = (): void => this.draw(this.trial.filled(), { isStep: true });
    this.trial = new Trial({ tree, page, stateOf, onSay, onChange });
    this.shown = this.trial.filled();
    this.depth = this.trial.depth;
    this.page = this.pageOf(this.shown);
    this.hold();
    this.playing = play(frame.page, this.shown, { skin, isPlain: true });
    this.settle();
    this.offer();
    frame.page.tabIndex = -1;
    frame.page.setAttribute("role", "group");
    this.arrive();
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
  /** Shows what the trial says by now. `isStep` says that whoever tries the page has done something. */
  private draw(next: Filled, { to = SAME, isStep = false }: Drawing): void {
    const { trial, shown, scrolls } = this;
    const isOther = next.screen !== to(shown.screen);
    if (isOther) {
      scrolls.set(
        shown.screen,
        this.views.map((view) => [view.scrollLeft, view.scrollTop]),
      );
    }
    this.take(next, to);
    this.settle(isStep);
    if (isOther) {
      this.arrive();
    }
    this.depth = trial.depth;
    this.offer();
  }
  private take(next: Filled, to?: Follow): void {
    const { shown } = this;
    this.shown = next;
    if (next.drawing !== shown.drawing || next.screen !== shown.screen) {
      this.page = this.pageOf(next);
    }
    this.playing.show(next, { to });
  }
  private get views(): readonly Element[] {
    return [...this.frame.page.querySelectorAll(".v")];
  }
  /** Another page is there. A keyboard and a screen reader begin at its top, unless one comes back to it. */
  private arrive(): void {
    const { frame, shell, trial, depth, scrolls } = this;
    frame.page.setAttribute("aria-label", trial.at);
    const before = trial.depth < depth ? scrolls.get(trial.at) : undefined;
    for (const [k, view] of this.views.entries()) {
      [view.scrollLeft, view.scrollTop] = before?.[k] ?? [0, 0];
    }
    if (!shell.root.activeElement) {
      frame.page.focus({ preventScroll: true });
    }
  }
  private offer(): void {
    const { shell, trial, shown } = this;
    shell.edge.offer(trial.looks, later(shown.drawing, shown.screen));
  }
  private hold(): void {
    const [first] = this.page.cells;
    if (first) {
      this.frame.hold(first.box);
    }
  }
  /** Gives the page its room. Whatever still doesn't fit into the window scrolls from now on. */
  private settle(isStep = false): void {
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
    if (isStep) {
      // One begins at the top of what has just opened. Chrome would begin at what has the focus in there.
      for (const view of this.views.filter((one) => !views.includes(one))) {
        view.scrollTop = 0;
      }
    } else if (focused !== frame.page) {
      // Somebody else has drawn, or the keyboard of a phone has come up. One still sees where one types.
      focused?.scrollIntoView({ block: "nearest" });
    }
  }

  // --- from outside

  show(tree: Try["tree"], to = SAME): boolean {
    const { trial, shown } = this;
    const isThere = trial.show(tree, to);
    if (isThere) {
      this.scrolls = new Map([...this.scrolls].map(([page, all]) => [to(page), all]));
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
    const { edge } = this.shell;
    root.addEventListener("keydown", (event) => this.key(event as KeyboardEvent), { signal });
    // Nothing may have the focus. Then a key goes to the whole document, and the player has seen it before.
    const everywhere = (event: KeyboardEvent): void => {
      if (event.target === document.body) {
        this.key(event);
      }
    };
    document.addEventListener("keydown", everywhere, { signal });
    for (const name of OWN) {
      root.addEventListener(name, (event) => event.stopPropagation(), { signal });
    }
    // An arrow says where a link leads. A browser would go to the top of the board.
    for (const name of ["click", "auxclick"]) {
      const stay = (event: Event): void => {
        if (event.target instanceof Element && event.target.closest("a")) {
          event.preventDefault();
        }
      };
      root.addEventListener(name, stay, { signal });
    }
    this.frame.room.addEventListener("pointerdown", () => edge.shut(), { signal });
  }
  /** Escape closes what is in front first. */
  private key(event: KeyboardEvent): void {
    event.stopPropagation();
    // It can also end a word that somebody puts together out of several keys. Safari says so by a number.
    const isWord = event.isComposing || event.keyCode === 229;
    if (event.key === "Escape" && !event.defaultPrevented && !isWord) {
      event.preventDefault();
      if (!this.shell.edge.shut()) {
        this.onLeave?.();
      }
    }
  }
}
