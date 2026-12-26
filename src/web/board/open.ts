// A board in an element of a page. It needs a size, and it brings everything else along.
import type { Wire, Who } from "#board/wire";
import type { Skin } from "#skin/skin";
import { itemsOf, look } from "#web/board/commands";
import { Field } from "#web/board/field";
import { Hand } from "#web/board/hand";
import { takeKey } from "#web/board/keys";
import { measureOf, newPaint, type Paint } from "#web/board/paint";
import { Panel } from "#web/board/panel";
import { Stage } from "#web/board/stage";
import { Surface } from "#web/board/surface";

export interface Options {
  /** Where the strokes go, and where they come from. `alone()` is a board without a server. */
  readonly wire: Wire;
  readonly me: Who;
  readonly skin: Skin;
  /** Without it, one can look at the board, but not draw on it. */
  readonly canDraw?: boolean;
}
export interface Board {
  /** Brings a page or a box into sight, by its address, or the whole board with "all". */
  readonly look: (at: string) => void;
  readonly close: () => void;
}
export function openBoard(root: HTMLElement, options: Options): Board {
  const opened = new Opened(root, options);
  return { look: (at) => look(opened.surface, at), close: () => opened.close() };
}

class Opened {
  readonly surface: Surface;
  private readonly options: Options;
  private readonly over = new AbortController();
  private readonly night = matchMedia("(prefers-color-scheme: dark)");
  private readonly field: Field;
  private readonly panel: Panel;
  private readonly stage: Stage;
  private readonly hand: Hand;
  private readonly watcher = new ResizeObserver(() => this.resize());
  private readonly leave: () => void;
  private paint: Paint;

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
    this.field = new Field(surface, signal);
    this.panel = new Panel(root, this.field.element, gauge);
    const { panel, field } = this;
    this.hand = new Hand(panel.canvas, surface, this.desk(), signal);
    this.stage = new Stage(panel.canvas, surface, field, this.paint, () => this.before());
    panel.paint(this.paint.tint);
    // The bar first, because it takes some of the room away.
    this.refresh();
    this.resize();
    surface.begin();
    this.leave = surface.strokes.open();
    look(surface, "all", true);
    this.watcher.observe(panel.board);
    this.night.addEventListener("change", () => this.renew(), { signal });
    document.fonts.addEventListener("loadingdone", () => this.renew(), { signal });
    panel.board.addEventListener("keydown", (event) => this.key(event), { signal });
    panel.board.addEventListener("pointerdown", () => this.takeFocus(), { signal });
    if (!this.stage.canDraw) {
      panel.say("This browser has no WebGL2, and the board needs it.");
    }
    this.takeFocus();
  }
  private newPaint(gauge: HTMLElement): Paint {
    return newPaint(this.options.skin, this.night.matches, gauge);
  }
  private desk(): ConstructorParameters<typeof Hand>[2] {
    return {
      measure: () => measureOf(this.paint, this.surface.view.zoom),
      canDraw: this.options.canDraw !== false,
      write: (path) => this.field.write(path),
      writeOn: ({ x, y, wide }) => {
        const id = `n${Date.now().toString(36)}`;
        this.field.writeOn(id, [x, y - 30], wide);
      },
      finish: () => this.field.finish(),
    };
  }
  /** Keys belong to the board while somebody has to do with it, but not to one that only came into sight. */
  private takeFocus(): void {
    const { board } = this.panel;
    const home = board.getRootNode() as ShadowRoot;
    if (!this.field.isOpen && home.activeElement !== board) {
      board.focus({ preventScroll: true });
    }
  }
  private key(event: KeyboardEvent): void {
    const { surface, field, options, hand } = this;
    if (event.key === "Escape" && surface.act) {
      hand.cancel();
      event.preventDefault();
    } else if (options.canDraw !== false && takeKey(event, surface, field)) {
      event.preventDefault();
    }
  }

  /** Right before a picture. */
  private before(): void {
    this.hand.step();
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
    const { clientWidth: wide, clientHeight: high } = this.panel.board;
    const isNarrow = wide < 640;
    const { offsetHeight } = this.panel.bar.element;
    this.surface.pane = {
      ...{ wide, high, top: isNarrow ? 38 : 46 },
      ...{ bottom: offsetHeight + (isNarrow ? 18 : 26), side: isNarrow ? 10 : 24 },
    };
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
    const { sheets, copy } = surface;
    const isBusy = field.isOpen || surface.act !== undefined;
    const isEmpty = sheets.all.length === 0 && copy.notes.size === 0 && !isBusy;
    panel.suggest(...(isEmpty ? ["Draw. A line, to write on.", "A box, to begin a page."] : []));
  }
  close(): void {
    this.leave();
    this.over.abort();
    this.watcher.disconnect();
    this.stage.close();
    this.panel.close();
  }
}
