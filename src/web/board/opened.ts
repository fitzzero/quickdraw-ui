// An open board: the surface with what it shows, and everything that listens to somebody.
import { itemsOf, lookFirst } from "#web/board/commands";
import { Company } from "#web/board/company";
import { Field } from "#web/board/field";
import { Hand } from "#web/board/hand";
import { Keyboard } from "#web/board/keyboard";
import type { Options } from "#web/board/open";
import { measureOf, newPaint, type Paint } from "#web/board/paint";
import { Panel } from "#web/board/panel";
import { Stage } from "#web/board/stage";
import { Surface } from "#web/board/surface";

/** What an empty board says to whoever may draw, and to whoever may only look. */
const [BEGIN, NOTHING] = [
  ["Draw. A line, to write on.", "A box, to begin a page."],
  ["Nothing here yet."],
];

export class Opened {
  readonly surface: Surface;
  private readonly options: Options;
  private readonly over = new AbortController();
  private readonly night = matchMedia("(prefers-color-scheme: dark)");
  private readonly field: Field;
  private readonly panel: Panel;
  private readonly stage: Stage;
  private readonly hand: Hand;
  private readonly keyboard: Keyboard;
  private readonly company: Company;
  private readonly watcher = new ResizeObserver(() => this.resize());
  private paint: Paint;
  private ink: Options["ink"];
  /** What was on the board when it was opened has come into sight. */
  private hasLooked = false;

  constructor(root: HTMLElement, options: Options) {
    const { signal } = this.over;
    [this.options, this.ink] = [options, options.ink];
    const gauge = document.createElement("div");
    this.paint = this.newPaint(gauge);
    this.surface = new Surface(options.wire, this.paint, {
      wake: () => this.stage?.wake(),
      refresh: () => this.refresh(),
      follow: (to) => {
        this.field.follow(to);
        this.company?.follow(to);
      },
      say: (what) => this.panel?.say(what),
      turnPages: () => this.panel?.bar.turn("pages"),
    });
    const { surface } = this;
    this.field = new Field(surface, signal, (isLeft) => this.afterTyping(isLeft));
    const cover = options.cover?.top ?? 0;
    this.panel = new Panel(root, this.field.element, gauge, cover, (press, isByHand) => {
      this.field.finish();
      if (isByHand && this.surface.talk?.isWriting) {
        // Whoever presses here is at the board again. But the press itself can begin another word.
        this.panel.board.focus({ preventScroll: true });
      }
      press();
      if (isByHand || !this.panel.focused) {
        this.takeFocus();
      }
    });
    const { panel, field } = this;
    this.hand = new Hand(panel.canvas, surface, this.desk(), signal);
    this.keyboard = new Keyboard(surface, field, this.hand, panel, signal);
    this.company = new Company(options.wire, { surface, field, panel }, signal, {
      onLevel: () => this.stop(),
      onRoom: () => this.resize(),
    });
    this.company.paint(this.paint.colors);
    const { others, voices } = this.company;
    this.stage = new Stage(panel.canvas, surface, { field, others, voices }, this.paint, () =>
      this.before(),
    );
    panel.paint(this.paint.tint);
    // The bar first, because it takes some of the room away.
    this.refresh();
    this.resize();
    surface.strokes.open();
    this.watcher.observe(panel.board);
    this.watcher.observe(this.company.following.people.element);
    this.night.addEventListener("change", () => this.renew(), { signal });
    document.fonts.addEventListener("loadingdone", () => this.renew(), { signal });
    panel.board.addEventListener("pointerdown", () => this.takeFocus(), { signal });
    if (!this.stage.canDraw) {
      panel.say("This browser has no WebGL2, and the board needs it.");
    }
  }
  private newPaint(gauge: HTMLElement): Paint {
    return newPaint(this.options.skin, this.night.matches, gauge, this.ink);
  }
  setInk(ink: NonNullable<Options["ink"]>): void {
    if (ink !== this.ink && !this.over.signal.aborted) {
      this.ink = ink;
      this.renew();
      this.options.onInk?.(ink);
    }
  }
  private desk(): ConstructorParameters<typeof Hand>[2] {
    const { field, panel, surface } = this;
    return {
      measure: () => measureOf(this.paint, surface.view.zoom),
      get canDraw() {
        return surface.canDraw;
      },
      write: (path) => field.write(path),
      change: (note, isNew) => field.change(note, "", isNew),
      // Words stand on a line, and not below it.
      writeOn: ({ x, y }) => field.writeOn([x, y - surface.sentences.letters.line]),
      finish: () => {
        field.finish();
        panel.bar.close();
      },
      wait: (at, isDone) => panel.wait(at, isDone),
      say: (what) => panel.say(what),
    };
  }

  // --- the focus

  /**
   * Keys belong to the board while somebody has to do with it, but not to one that only came into sight. Whoever writes
   * in a thread points at boxes, and goes on writing.
   */
  private takeFocus(): void {
    const { panel, field, surface } = this;
    const isTyping = field.isOpen || panel.bar.isTyping || surface.talk?.isWriting === true;
    if (!isTyping && panel.focused !== panel.board) {
      panel.board.focus({ preventScroll: true });
    }
  }
  /** Whoever `isLeft` has gone somewhere else with the focus, and wants to stay there. */
  private afterTyping(isLeft: boolean): void {
    this.keyboard.goBack();
    if (!isLeft) {
      this.takeFocus();
    }
  }
  /** Somebody may only look from now on. Nothing comes of what they were about to do. */
  private stop(): void {
    if (!this.surface.canDraw) {
      this.hand.cancel();
      this.field.finish(false);
    }
  }

  // --- what one sees

  /** Right before a picture. */
  private before(): void {
    // Whoever follows somebody sees what those do, from the first page on.
    this.hasLooked ||= this.company.following.whom !== undefined || lookFirst(this.surface);
    this.hand.step();
    this.keyboard.step();
    this.company.step();
    if (window.devicePixelRatio !== this.paint.density) {
      this.renew();
    }
  }
  private renew(): void {
    this.paint = this.newPaint(this.panel.gauge);
    this.panel.paint(this.paint.tint);
    this.company.paint(this.paint.colors);
    this.surface.renew(this.paint);
    this.stage.renew(this.paint);
  }
  private resize(): void {
    const { surface, panel } = this;
    const { voices, following } = this.company;
    panel.bar.fit();
    const { clientWidth: wide, clientHeight: high } = panel.board;
    const { top, bottom } = panel.covered;
    const isNarrow = wide < 640;
    // On a phone, a page is as wide as the window. There, what stands above it stays clear of the signs.
    const hasSigns = voices.hasCorner || following.people.element.offsetHeight > 0;
    const signs = isNarrow && hasSigns ? 32 : 0;
    const { covered } = voices;
    const low = Math.max(bottom, covered.bottom);
    // Above a page, there is its name.
    surface.pane = {
      ...{ wide, high, top: top + (isNarrow ? 38 : 46) + signs },
      ...{ bottom: low + (isNarrow ? 10 : 14), side: isNarrow ? 10 : 24, right: covered.right },
    };
    if (!this.hasLooked && surface.sheets.all.length === 0) {
      surface.begin();
    }
    this.stage.wake();
  }
  /** What is HTML says what is selected now. */
  private refresh(): void {
    const { panel, surface, field, company, keyboard } = this;
    if (!keyboard) {
      return;
    }
    panel.bar.show(itemsOf(surface, field, keyboard.clipboard));
    if (field.isOpen) {
      // Whoever types doesn't need the panel any more.
      panel.bar.close();
    }
    company?.check();
    const { sheets, sentences, strokes } = surface;
    const isBusy = field.isOpen || surface.act !== undefined || !strokes.hasCome;
    const isEmpty = sheets.all.length + sentences.all.length === 0 && !isBusy;
    panel.suggest(...(isEmpty ? (surface.canDraw ? BEGIN : NOTHING) : []));
  }
  close(): void {
    // Whoever goes away while they type mean what they have typed.
    this.field.finish();
    this.surface.strokes.close();
    this.over.abort();
    this.company.close();
    this.watcher.disconnect();
    this.stage.close();
    this.panel.close();
  }
}
