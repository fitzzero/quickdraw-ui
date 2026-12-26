// Runs a page. First it's HTML, which the browser lays out and draws. As soon as the engine can, it draws
// the same page below, and the HTML stays on top of it, see-through. Without a graphics card, or when
// it goes away, the HTML is the page.
import type { Filled } from "#draw/fill";
import { prepare } from "#engine/page";
import { inDark, inLight, type Skin } from "#skin/skin";
import { newPainter, type WebPainter } from "#web/painter";
import { Picture } from "#web/picture";
import { Sheets } from "#web/sheets";
import { type Spot, Twin } from "#web/twin";

export interface Options {
  readonly skin: Skin;
  /** The browser draws the page, and the engine stays out of it. */
  readonly isPlain?: boolean;
  /** Called when the engine takes over, and when it lets go. */
  readonly onDrawn?: (isDrawn: boolean) => void;
}
export interface Playing {
  /** Shows a page with other values, or another one. So far that writes all of it anew. */
  readonly show: (page: Filled) => void;
  /** Lets the browser draw it, or the engine again. Nothing moves then. */
  readonly setPlain: (isPlain: boolean) => void;
  /** For whoever makes the page bigger or smaller from outside. A browser tells nobody about that. */
  readonly measure: () => void;
  /** Ends it. The page stays in its element, as HTML that nobody looks after. */
  readonly close: () => void;
}

/**
 * Shows a page in this element, which has to have a size. If the page is in there already, because a
 * build wrote it, it stays, so it has to say the same. There can be one page in each document or
 * shadow root. In an app with style sheets of its own, a shadow root also keeps those out.
 */
export function play(root: HTMLElement, page: Filled, options: Options): Playing {
  const player = new Player(root, page, options);
  return {
    show: (next) => player.show(next),
    setPlain: (isPlain) => player.setPlain(isPlain),
    measure: () => player.measure(),
    close: () => player.close(),
  };
}

class Player {
  private readonly root: HTMLElement;
  private readonly options: Options;
  private readonly canvas = document.createElement("canvas");
  private readonly sheets: Sheets;
  private readonly over = new AbortController();
  private readonly night = matchMedia("(prefers-color-scheme: dark)");
  /** Somebody gives everything colors of their own, so that they can read it. */
  private readonly forced = matchMedia("(forced-colors: active)");
  private isPrinting = false;
  private readonly watcher = new ResizeObserver(([entry]) => {
    const { width = 0, height = 0 } = entry?.contentRect ?? {};
    [this.wide, this.high] = [width, height];
    // Right now and not with the next frame, so the picture never has another size than the page.
    this.measure();
  });
  private page: Filled;
  private twin: Twin;
  private painter: WebPainter | undefined;
  private picture: Picture | undefined;
  private isPlain: boolean;
  private isDrawn = false;
  private wide = 0;
  private high = 0;
  /** For which density, and for which zoom, the picture is made. */
  private made = "";
  /** For which size of the screen the canvas is made. */
  private fitted = "";
  private asked = 0;

  constructor(root: HTMLElement, page: Filled, options: Options) {
    this.root = root;
    this.page = page;
    this.options = options;
    this.isPlain = options.isPlain ?? false;
    this.sheets = new Sheets(root);
    root.classList.add("qd");
    this.twin = this.open(page);
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.hidden = true;
    root.prepend(this.canvas);
    this.listen();
    this.watcher.observe(root);
    // The browser shows the HTML first, so nobody waits for the engine to see words.
    requestAnimationFrame(() => setTimeout(() => this.start()));
  }

  // --- the page

  private open(page: Filled): Twin {
    const { drawing, screen, values } = page;
    const { skin } = this.options;
    this.sheets.open(page, skin);
    const now = this.night.matches ? inDark(skin) : inLight(skin);
    return new Twin(this.root, prepare(drawing, screen, now), values);
  }
  show(page: Filled): void {
    const isOther = page.drawing !== this.page.drawing || page.screen !== this.page.screen;
    if (isOther) {
      this.sheets.close();
    }
    const before = isOther ? [] : scrollsOf(this.root);
    this.root.replaceChildren(this.canvas);
    this.page = page;
    this.twin = this.open(page);
    this.sheets.color(!this.isDrawn);
    restore(this.root, before);
    this.renew();
  }

  // --- the engine

  private start(): void {
    if (this.over.signal.aborted || this.painter) {
      return;
    }
    this.painter = newPainter(this.canvas);
    this.wait();
  }
  private wait(): void {
    if (this.painter && !this.painter.isReady()) {
      requestAnimationFrame(() => this.wait());
      return;
    }
    this.frame();
  }
  /** Draws with the next frame of the screen. */
  private ask(): void {
    if (this.asked === 0) {
      this.asked = requestAnimationFrame(() => this.frame());
    }
  }
  private frame(): void {
    cancelAnimationFrame(this.asked);
    this.asked = 0;
    const { painter, wide, high } = this;
    const isAsked = !this.isPlain && !this.isPrinting && !this.forced.matches;
    const canDraw = isAsked && wide > 0 && high > 0 && painter?.isReady() === true;
    if (canDraw) {
      this.pictureNow().draw(painter, wide, high);
    }
    this.turn(canDraw);
  }
  /** The picture for what the screen is like right now. */
  private pictureNow(): Picture {
    const { twin, wide } = this;
    const { width } = this.root.getBoundingClientRect();
    // Only a page around this one can make it bigger or smaller. Everything closer is how browsers round.
    const zoom = Math.abs(width / wide - 1) < 0.001 ? 1 : width / wide;
    const density = devicePixelRatio;
    const made = `${density} ${zoom}`;
    if (!this.picture || this.made !== made) {
      twin.zoom = zoom;
      this.picture = new Picture(twin, twin.page.skin, density);
      this.made = made;
    }
    this.fit(density * zoom);
    return this.picture;
  }
  /** One pixel of the canvas for each of the screen, whatever the page is zoomed to. */
  private fit(scale: number): void {
    const { canvas, wide, high } = this;
    const [across, down] = [Math.round(wide * scale), Math.round(high * scale)];
    const fitted = `${across} ${down} ${scale}`;
    if (this.fitted !== fitted) {
      this.fitted = fitted;
      [canvas.width, canvas.height] = [across, down];
      [canvas.style.width, canvas.style.height] = [`${across / scale}px`, `${down / scale}px`];
    }
  }
  /** Passes the page to the engine, or back to the browser. */
  private turn(isDrawn: boolean): void {
    if (this.isDrawn === isDrawn) {
      return;
    }
    this.isDrawn = isDrawn;
    this.canvas.hidden = !isDrawn;
    this.sheets.color(!isDrawn);
    this.options.onDrawn?.(isDrawn);
  }

  /** Everything that the picture knows is out of date. The new one is there before anybody sees the page. */
  private renew(): void {
    this.picture = undefined;
    this.frame();
  }
  setPlain(isPlain: boolean): void {
    this.isPlain = isPlain;
    this.frame();
  }
  measure(): void {
    this.picture?.resize();
    this.frame();
  }

  // --- what happens to a page

  private listen(): void {
    const { root, canvas, night, forced } = this;
    const { signal } = this.over;
    const change = (): void => {
      this.picture?.change();
      this.ask();
    };
    root.addEventListener("scroll", () => this.ask(), { signal, capture: true, passive: true });
    // The field with the focus shows its words by itself.
    for (const name of ["focusin", "focusout", "input"]) {
      root.addEventListener(name, change, { signal });
    }
    root.addEventListener("pointerdown", ({ target }) => this.hold(target), { signal });
    for (const name of ["pointerup", "pointercancel"]) {
      window.addEventListener(name, () => this.hold(null), { signal });
    }
    window.addEventListener("resize", () => this.ask(), { signal });
    this.followDensity();
    night.addEventListener("change", () => this.changeSkin(), { signal });
    forced.addEventListener("change", () => this.frame(), { signal });
    document.fonts.addEventListener("loadingdone", () => this.renew(), { signal });
    window.addEventListener("beforeprint", () => this.print(true), { signal });
    window.addEventListener("afterprint", () => this.print(false), { signal });
    canvas.addEventListener("webglcontextlost", (event) => this.lose(event), { signal });
    canvas.addEventListener("webglcontextrestored", () => this.start(), { signal });
  }
  /** When a window goes to another screen, nothing says so but this. It has to be asked anew each time. */
  private followDensity(): void {
    const now = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    const change = (): void => {
      this.frame();
      this.followDensity();
    };
    now.addEventListener("change", change, { once: true, signal: this.over.signal });
  }
  private lose(event: Event): void {
    // Without this, it wouldn't come back.
    event.preventDefault();
    this.painter = undefined;
    this.picture = undefined;
    this.turn(false);
  }
  /** The HTML stays, and its style sheets know both sides already. */
  private changeSkin(): void {
    this.twin = this.open(this.page);
    this.renew();
  }
  /** On paper, words are better than a picture of them. */
  private print(isPrinting: boolean): void {
    this.isPrinting = isPrinting;
    this.frame();
  }
  private hold(target: EventTarget | null): void {
    const { picture } = this;
    const held = target instanceof Element ? this.twin.boxAt(target.closest("button")) : undefined;
    if (picture && !isSame(picture.held, held)) {
      picture.held = held;
      picture.change();
      this.ask();
    }
  }

  close(): void {
    this.over.abort();
    this.watcher.disconnect();
    cancelAnimationFrame(this.asked);
    this.painter?.close();
    // It may not have been ready yet, and nobody waits for it now.
    this.painter = undefined;
    this.canvas.remove();
    this.sheets.color(true);
  }
}
const isSame = (one: Spot | undefined, other: Spot | undefined): boolean =>
  one?.part === other?.part && one?.at === other?.at;

const scrollersIn = (root: HTMLElement): readonly Element[] => [...root.querySelectorAll(".v")];
const scrollsOf = (root: HTMLElement): readonly Scroll[] =>
  scrollersIn(root).map(({ scrollLeft, scrollTop }) => ({ left: scrollLeft, top: scrollTop }));
interface Scroll {
  readonly left: number;
  readonly top: number;
}
function restore(root: HTMLElement, scrolls: readonly Scroll[]): void {
  for (const [k, scroller] of scrollersIn(root).entries()) {
    scroller.scrollTo(scrolls[k]);
  }
}
