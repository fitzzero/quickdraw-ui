// An open board: the surface with what it shows, and everything that listens to somebody.
import { itemsOf, lookFirst } from "#web/board/commands";
import { Field } from "#web/board/field";
import { Hand } from "#web/board/hand";
import { Keyboard } from "#web/board/keyboard";
import { takeKey } from "#web/board/keys";
import type { Options } from "#web/board/open";
import { measureOf, newPaint, type Paint } from "#web/board/paint";
import { Panel } from "#web/board/panel";
import { Stage } from "#web/board/stage";
import { Surface } from "#web/board/surface";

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
  private readonly watcher = new ResizeObserver(() => this.resize());
  private readonly leave: () => void;
  private paint: Paint;
  /** What was on the board when it was opened has come into sight. */
  private hasLooked = false;

  constructor(root: HTMLElement, options: Options) {
    const { signal } = this.over;
    this.options = options;
    const gauge = document.createElement("div");
    this.paint = this.newPaint(gauge);
    this.surface = new Surface(options.wire, this.paint, {
      wake: () => this.stage?.wake(),
      refresh: () => this.refresh(),
      say: (what) => this.panel?.say(what),
    });
    const { surface } = this;
    this.field = new Field(surface, signal, (isLeft) => this.afterTyping(isLeft));
    this.panel = new Panel(root, this.field.element, gauge, (press, isByHand) => {
      this.field.finish();
      press();
      if (isByHand || !this.panel.focused) {
        this.takeFocus();
      }
    });
    const { panel, field } = this;
    this.keyboard = new Keyboard(surface, field, panel.board, signal);
    this.hand = new Hand(panel.canvas, surface, this.desk(), signal);
    this.stage = new Stage(panel.canvas, surface, field, this.paint, () => this.before());
    panel.paint(this.paint.tint);
    // The bar first, because it takes some of the room away.
    this.refresh();
    this.resize();
    this.leave = surface.strokes.open();
    this.watcher.observe(panel.board);
    this.night.addEventListener("change", () => this.renew(), { signal });
    document.fonts.addEventListener("loadingdone", () => this.renew(), { signal });
    panel.board.addEventListener("keydown", (event) => this.key(event), { signal });
    panel.board.addEventListener("pointerdown", () => this.takeFocus(), { signal });
    if (!this.stage.canDraw) {
      panel.say("This browser has no WebGL2, and the board needs it.");
    }
  }
  private newPaint(gauge: HTMLElement): Paint {
    return newPaint(this.options.skin, this.night.matches, gauge);
  }
  private desk(): ConstructorParameters<typeof Hand>[2] {
    const { field, panel, surface } = this;
    return {
      measure: () => measureOf(this.paint, surface.view.zoom),
      canDraw: this.options.canDraw !== false,
      write: (path) => field.write(path),
      change: (note) => field.change(note),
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

  /** Keys belong to the board while somebody has to do with it, but not to one that only came into sight. */
  private takeFocus(): void {
    const { panel, field } = this;
    if (!field.isOpen && panel.focused !== panel.board) {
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
  private key(event: KeyboardEvent): void {
    const { surface, field, options, hand, panel } = this;
    if (event.key === "Escape" && (surface.act || panel.bar.isOpen)) {
      // One press ends one thing. What is selected stays that.
      hand.cancel();
      panel.bar.close();
      event.preventDefault();
    } else if (panel.focused === panel.board || event.ctrlKey || event.metaKey) {
      // With a button of the bar in the focus, Enter presses that one.
      if (options.canDraw !== false && takeKey(event, surface, field)) {
        event.preventDefault();
      }
    }
  }

  // --- what one sees

  /** Right before a picture. */
  private before(): void {
    this.hasLooked ||= lookFirst(this.surface);
    this.hand.step();
    this.keyboard.step();
    if (window.devicePixelRatio !== this.paint.density) {
      this.renew();
    }
  }
  private renew(): void {
    this.paint = this.newPaint(this.panel.gauge);
    this.panel.paint(this.paint.tint);
    this.surface.renew(this.paint);
    this.stage.renew(this.paint);
  }
  private resize(): void {
    const { surface, panel } = this;
    panel.bar.fit();
    const { clientWidth: wide, clientHeight: high } = panel.board;
    const { top, bottom } = panel.covered;
    const isNarrow = wide < 640;
    // Above a page, there is its name.
    surface.pane = {
      ...{ wide, high, top: top + (isNarrow ? 38 : 46) },
      ...{ bottom: bottom + (isNarrow ? 10 : 14), side: isNarrow ? 10 : 24 },
    };
    if (!this.hasLooked && surface.sheets.all.length === 0) {
      surface.begin();
    }
    this.stage.wake();
  }
  /** What is HTML says what is selected now. */
  private refresh(): void {
    const { panel, surface, field, options } = this;
    if (!panel) {
      return;
    }
    if (options.canDraw !== false) {
      panel.bar.show(itemsOf(surface, field));
    }
    if (field.isOpen || surface.act) {
      // Whoever does something else doesn't need the panel any more.
      panel.bar.close();
    }
    const { sheets, sentences } = surface;
    const isBusy = field.isOpen || surface.act !== undefined || options.canDraw === false;
    const isEmpty = sheets.all.length + sentences.all.length === 0 && !isBusy;
    panel.suggest(...(isEmpty ? ["Draw. A line, to write on.", "A box, to begin a page."] : []));
  }
  close(): void {
    this.leave();
    this.over.abort();
    this.watcher.disconnect();
    this.surface.strokes.close();
    this.stage.close();
    this.panel.close();
  }
}
