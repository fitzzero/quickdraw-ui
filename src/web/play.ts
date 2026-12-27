// Runs a page. First it's HTML, which the browser lays out and draws. As soon as the engine can, it draws
// the same page below, and the HTML stays on top of it, see-through. Without a graphics card, or when
// it goes away, the HTML is the page.
import { open, type Opened, type Screen } from "#engine/screen";
import { Arrival, PageSize, type Place } from "#web/arrive";
import { Faces } from "#web/faces";
import { Hands, type Stage } from "#web/hands";
import { isHidden, newPainter, type WebPainter } from "#web/painter";
import { type Now, Picture, type Touched } from "#web/picture";
import type { Filled, How, Options, Playing, Skin } from "#web/playing";
import { Sheets } from "#web/sheets";
import { type Follow, stay } from "#web/stay";
import { type Change, type Spot, Twin } from "#web/twin";

export type { How, Options, Playing } from "#web/playing";

/**
 * Shows a page in this element, which has to have a size. A `Screen` has a state of its own, and the
 * page follows it. If the page is in the element already, because a build wrote it, it stays, so it
 * has to say the same. There can be one page in each document or shadow root. In an app with style
 * sheets of its own, a shadow root also keeps those out.
 */
export function play<S extends object>(
  root: HTMLElement,
  page: Filled | Screen<S>,
  options: Options,
): Playing {
  const player = new Player(root, begin(page), options);
  return {
    show: (next, how = {}) => player.show(begin(next), how, "start" in next),
    place: () => player.place(),
    setPlain: (isPlain) => player.setPlain(isPlain),
    wear: (skin) => player.wear(skin),
    measure: () => player.measure(),
    close: () => player.close(),
  };
}
/** Opens a screen. What it gets is called whenever the state has changed. */
type Begin = (onChange: () => void) => Opened;
/** A page without a state of its own is a screen that always shows the same. */
const begin =
  <S extends object>(page: Filled | Screen<S>): Begin =>
  (onChange) =>
    "start" in page ? open(page, onChange) : { show: () => page, close: () => undefined };

/** So many rows of a long list come with each frame in which nothing else happens. */
const MORE = 6;

/** So many times `play` tries a fresh canvas when a busy browser refuses WebGL2 at first. */
const [TRIES, PAUSE] = [4, 250];

const NOBODY: Touched = { hovered: [], held: undefined };
/** No box has another address than before. */
const SAME: Follow = (path) => path;
class Player implements Stage {
  twin: Twin;
  private readonly root: HTMLElement;
  private readonly options: Options;
  private skin: Skin;
  private canvas: HTMLCanvasElement;
  private readonly sheets: Sheets;
  private readonly hands: Hands;
  private readonly over = new AbortController();
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  /** Somebody gives everything colors of their own, so that they can read it. */
  private readonly forced = matchMedia("(forced-colors: active)");
  private isPrinting = false;
  /** Brings everything to where it was scrolled before that. */
  private scrollBack: (() => void) | undefined;
  private readonly size: PageSize;
  private readonly watcher = new ResizeObserver(([entry]) => {
    this.size.hear(entry?.contentRect ?? { width: 0, height: 0 });
    // Right now and not with the next frame, so the picture never has another size than the page.
    this.measure();
  });
  private opened: Opened;
  private page: Filled;
  /** The state has changed, and the page doesn't show that yet. */
  private isOld = false;
  private readonly arrival: Arrival;
  /** A field that shows what somebody typed. By the next frame, it's what the state says. */
  private typed: Spot | undefined;
  private painter: WebPainter | undefined;
  private picture: Picture | undefined;
  /** What a hand does. Every new picture hears of it from here, because a browser says it only once. */
  private touched = NOBODY;
  /** The page looks different than in the last picture. */
  private isDue = true;
  private isPlain: boolean;
  private isDrawn = false;
  private readonly faces: Faces;
  /** A picture that code gives has come, and the page doesn't show it yet. */
  private hasCome = false;
  /** For which density, and for which zoom, the picture is made. */
  private made = "";
  /** For which size of the screen the canvas is made. */
  private fitted = "";
  private asked = 0;
  private tries = 0;
  private retry = 0;

  constructor(root: HTMLElement, start: Begin, options: Options) {
    [this.root, this.options, this.skin] = [root, options, options.skin];
    this.isPlain = options.isPlain ?? false;
    this.sheets = new Sheets(root);
    this.size = new PageSize(root);
    this.arrival = new Arrival(root, this.size);
    const come = (): void => {
      // Many can come at the same moment. All of them are there with the next frame.
      this.hasCome = true;
      this.ask();
    };
    this.faces = new Faces(root, come, options.checks);
    root.classList.add("qd");
    this.opened = start(this.outdate);
    this.page = this.opened.show();
    this.twin = this.open(this.page);
    this.canvas = this.newCanvas();
    root.prepend(this.canvas);
    this.hands = new Hands(root, this, this.over.signal);
    this.hands.tops.settle(true);
    this.hands.tops.stand();
    this.listen();
    this.watcher.observe(root);
    // The browser shows the HTML first, so nobody waits for the engine to see words.
    requestAnimationFrame(() => setTimeout(() => this.start()));
  }

  // --- the page

  private open(page: Filled): Twin {
    this.sheets.open(page, this.skin);
    // Whatever somebody typed there, it isn't this page.
    this.typed = undefined;
    const shown = this.sheets.pageIn(page, this.skin);
    const twin = new Twin(this.root, shown, page.values, this.faces);
    twin.zoom = this.size.zoom;
    // It begins with the first rows of a long list. One may see others, or more of them.
    twin.reach();
    return twin;
  }
  /** `isAnew` says that its state begins anew. */
  show(start: Begin, { to, at, skin = this.skin }: How, isAnew: boolean): void {
    this.opened.close();
    this.opened = start(this.outdate);
    this.isOld = false;
    const page = this.opened.show();
    if (this.isOn(page) && skin !== this.skin) {
      this.wear(skin);
    }
    this.use(skin);
    const isNext = !this.isHere(page, to) || (isAnew && !to);
    this.follow(page, { to, at: at ?? (isNext ? "start" : undefined) });
  }
  private isOn({ drawing, screen }: Filled): boolean {
    return drawing === this.page.drawing && screen === this.page.screen;
  }
  /** The same page, also when it's one of another drawing. */
  private isHere({ screen }: Filled, to = SAME): boolean {
    return screen === to(this.page.screen);
  }
  place(): Place {
    this.update();
    return this.atRest(() => this.arrival.placeOn(this.twin, this.page.drawing));
  }
  atRest<T>(then: () => T): T {
    return this.picture ? this.picture.gliding.atRest(then) : then();
  }
  /** Something came in. With the next frame, the page shows it, whatever else comes until then. */
  private readonly outdate = (): void => {
    this.isOld = true;
    this.ask();
  };
  update(): void {
    if (this.isOld) {
      this.isOld = false;
      if (!this.typed && !(this.isDue && this.isDrawn)) {
        // Nothing is left to do for the next frame, unless there is after this.
        cancelAnimationFrame(this.asked);
        this.asked = 0;
      }
      this.follow(this.opened.show());
    }
  }
  /** `at` says that somebody comes to this page. Without it, only what it shows has changed, or its drawing. */
  private follow(page: Filled, { to, at }: How = {}): void {
    const { arrival, twin, page: last } = this;
    const [isSame, isHere] = [this.isOn(page), this.isHere(page, to)];
    // First of all: whoever asks from here on where things are finds every row at its place.
    const glide = this.remember(isSame && !at);
    if (at || !isHere) {
      arrival.begin(at, { twin, tree: last.drawing, isSame });
    } else if (to) {
      // All of it stays as it is. And a place only knows the addresses that its boxes had before.
      arrival.end();
    }
    this.page = page;
    let change: Change | undefined;
    if (isSame) {
      change = twin.follow(page.values, arrival.rest.look(this));
      this.picture?.follow(change);
    } else if (isHere) {
      this.redraw(page, to);
    } else {
      this.write(page);
    }
    this.hands.tops.settle();
    if (this.twin.settle(this.hands.own.isNow)) {
      this.ask();
    }
    this.arrive(!change || change.isMoved || change.parts.size > 0);
    glide?.(change?.isMoved === true);
    // Last of all, because everything else has its place by then.
    this.hands.tops.stand();
    if (!isSame) {
      // Only now, so nobody sees it anywhere else first.
      this.renew();
    }
  }
  /**
   * Keeps where one sees each row, so that it can glide from there. Nothing does on a page that somebody has just come to,
   * for whoever wants less motion, or when nobody looks. Nor does it when the window has another size by now.
   */
  private remember(canGlide: boolean): ((isMoved: boolean) => void) | undefined {
    const { picture, arrival, calm } = this;
    const isAtOnce = !canGlide || calm.matches || document.hidden || arrival.isOn;
    // Asking for the size comes last: a browser may have to lay out the page for that.
    const isReady = !isAtOnce && this.isDrawn && this.canDraw && !this.size.isNews;
    return picture?.remember(this.now(performance.now()), isReady);
  }
  /**
   * Whoever has just come is where they belong, whatever has come in since. Says whether somebody is on their way. `isOther`
   * says that one sees something else now than before.
   */
  private arrive(isOther: boolean): boolean {
    const isComing = this.arrival.arrive(this.twin, this.page.drawing);
    if (isComing || isOther) {
      this.arrival.rest.wait(this);
      this.draw();
    }
    return isComing;
  }
  /** Something around the page has given it another shape. One still sees the same. */
  private keep(): void {
    this.twin.zoom = this.size.zoom;
    this.atRest(() => {
      if (!this.arrive(true)) {
        this.arrival.rest.hold(this);
      }
    });
    // Whatever was about to end just beyond the edge can be in sight now.
    this.picture?.gliding.scroll();
  }
  /** Another page in the place of this one. */
  private write(page: Filled): void {
    this.root.replaceChildren(this.canvas);
    this.takeOver(page);
  }
  /** The same page in another drawing. */
  private redraw(page: Filled, to = SAME): void {
    const settle = stay(this.twin, this.sheets.pageIn(page, this.skin), page.values, to);
    this.takeOver(page);
    settle(this.twin);
    this.hands.look();
  }
  /** What stands in the element is this page from now on, or nothing yet. */
  private takeOver(page: Filled): void {
    this.sheets.close();
    this.picture?.close();
    this.picture = undefined;
    this.twin = this.open(page);
    // Its boxes are others, and a browser says anew what the mouse is on.
    this.touched = NOBODY;
    this.sheets.color(!this.isDrawn);
  }

  // --- the picture

  private newCanvas(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    const { signal } = this.over;
    canvas.setAttribute("aria-hidden", "true");
    canvas.hidden = !this.isDrawn;
    canvas.addEventListener("webglcontextlost", (event) => this.lose(event), { signal });
    canvas.addEventListener("webglcontextrestored", () => this.start(), { signal });
    return canvas;
  }
  private start(): void {
    // Phones have room for only a few of them. Where the browser draws, nobody needs one.
    clearTimeout(this.retry);
    this.retry = 0;
    if (this.over.signal.aborted || this.painter || this.isPlain || isHidden()) {
      return;
    }
    if (this.tries > 0) {
      const fresh = this.newCanvas();
      this.canvas.replaceWith(fresh);
      [this.canvas, this.fitted] = [fresh, ""];
    }
    this.painter = newPainter(this.canvas, {
      program: this.skin.flesh?.program,
      onScreen: () => this.drawNow(),
    });
    if (this.painter) {
      this.tries = 0;
    } else if (this.tries < TRIES) {
      this.tries += 1;
      this.retry = window.setTimeout(() => this.start(), PAUSE * this.tries);
    }
    this.wait();
  }
  private wait(): void {
    if (this.painter && !this.painter.isReady()) {
      requestAnimationFrame(() => this.wait());
      return;
    }
    this.frame();
  }
  change({ part }: Pick<Spot, "part">): void {
    this.picture?.redraw(part);
    this.draw();
  }
  hold(held: Spot | undefined): void {
    this.touch({ ...this.touched, held });
  }
  hover(hovered: readonly Spot[]): void {
    this.touch({ ...this.touched, hovered });
  }
  private touch(touched: Touched): void {
    this.touched = touched;
    if (this.picture?.touch(touched)) {
      this.draw();
    }
  }
  check(spot: Spot): void {
    if (this.twin.isTyped(spot)) {
      this.typed = spot;
      this.ask();
    }
  }
  /**
   * Draws with the next frame of the screen. When the browser does that, rows may be missing all the same, or a menu has to
   * go along with its button.
   */
  private draw(): void {
    this.isDue = true;
    if (this.isDrawn || this.twin.isLong || this.hands.tops.isStanding) {
      this.ask();
    }
  }
  private ask(): void {
    if (this.asked === 0) {
      this.asked = requestAnimationFrame((time) => this.frame(time));
    }
  }
  /** Not only with the next frame. */
  private drawNow(): void {
    this.isDue = true;
    this.frame();
  }
  /** `time` says that this is a frame of the screen, and when it began. */
  private frame(time?: number): void {
    this.update();
    if (this.typed && this.twin.write(this.typed)) {
      this.change(this.typed);
    }
    this.typed = undefined;
    this.look();
    const { painter, twin, options, canDraw } = this;
    const now = this.now(time ?? performance.now());
    this.glide(now);
    // Only now, or all of that would ask for one more frame.
    cancelAnimationFrame(this.asked);
    this.asked = 0;
    if (this.size.isOther(time !== undefined, this.isDrawn)) {
      this.ask();
      return;
    }
    const isDrawing = canDraw && (this.isDue || !this.isDrawn);
    const isQuiet = !this.isDue && !isDrawing;
    this.isDue = false;
    twin.zoom = this.size.zoom;
    // The rows that a picture needs are there before it's drawn. On paper, all of them are.
    const isWaiting = this.rows(isQuiet);
    this.hands.tops.stand(this.isPrinting);
    if (painter && isDrawing) {
      const picture = this.pictureNow();
      picture.draw(painter, now);
      this.isDue = picture.isMoving;
      options.checks?.picture(twin.part, picture.placeOf);
    }
    this.turn(canDraw);
    if (isWaiting || this.isDue) {
      this.ask();
    }
  }
  private rows(isQuiet: boolean): boolean {
    if (this.isPrinting) {
      this.twin.showAll();
      return false;
    }
    return this.twin.reach(isQuiet ? MORE : 0);
  }
  /** Whatever is on its way goes on. By then, the mouse is on another row, and no browser says so. */
  private glide({ time }: Now): void {
    if (this.canDraw && this.picture?.gliding.step(time) && this.skin.flesh) {
      this.hands.look();
    }
  }
  /** Shows the pictures that have come. One that nobody sees right now is no reason to draw. */
  private look(): void {
    if (this.hasCome) {
      this.hasCome = false;
      for (const part of this.faces.look(this.twin)) {
        this.picture?.redraw(part);
        this.isDue ||= this.picture?.shows(part) === true;
      }
    }
  }
  private now(time: number): Now {
    return { wide: this.size.wide, high: this.size.high, seen: this.hands.tops.seen(), time };
  }
  /** Whether the engine can draw the page right now, and nobody wants the browser to do it. */
  private get canDraw(): boolean {
    const { painter, size } = this;
    const isAsked = !this.isPlain && !this.isPrinting && !this.forced.matches;
    return isAsked && size.wide > 0 && size.high > 0 && painter?.isReady() === true;
  }
  /** The picture for what the screen is like right now. */
  private pictureNow(): Picture {
    const { twin } = this;
    const { zoom } = twin;
    const density = devicePixelRatio;
    const made = `${density} ${zoom}`;
    if (!this.picture || this.made !== made) {
      this.picture?.close();
      this.picture = new Picture(twin, density, this.touched);
      this.made = made;
    }
    this.fit(density * zoom);
    return this.picture;
  }
  /** One pixel of the canvas for each of the screen, whatever the page is zoomed to. */
  private fit(scale: number): void {
    const { canvas } = this;
    const { wide, high } = this.size;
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
    if (!isDrawn) {
      // Where the browser draws, nothing is ever on its way.
      this.picture?.gliding.rest();
    }
    this.canvas.hidden = !isDrawn;
    this.sheets.color(!isDrawn);
    this.options.onDrawn?.(isDrawn);
  }

  /** Everything that the picture knows is out of date. The new one is there before anybody sees the page. */
  private renew(): void {
    this.picture?.close();
    this.picture = undefined;
    this.drawNow();
  }
  wear(skin: Skin): void {
    this.update();
    const { twin, sheets, picture, page } = this;
    const { rest } = this.arrival;
    if (this.isDrawn && skin.flesh === this.skin.flesh && !this.calm.matches) {
      picture?.leave(this.now(performance.now()));
    }
    // What one sees goes on from here to the other skin, and whatever was on its way is part of that.
    picture?.gliding.rest();
    const dye = (): void => sheets.change(page, skin, !this.isDrawn);
    twin.wear(sheets.pageIn(page, skin), dye, rest.look(this));
    picture?.wear();
    this.use(skin);
    rest.wait(this);
    this.draw();
  }
  /** Whatever comes from now on wears this skin. */
  private use(skin: Skin): void {
    const { painter } = this;
    const isOther = skin.flesh !== this.skin.flesh;
    this.skin = skin;
    if (isOther && painter) {
      // It needs another program. Until that one is ready, the browser draws.
      painter.use(skin.flesh?.program);
      this.turn(false);
      requestAnimationFrame(() => this.wait());
    }
  }
  setPlain(isPlain: boolean): void {
    this.isPlain = isPlain;
    this.tries = this.tries > 0 ? 1 : 0;
    this.start();
    this.frame();
  }
  measure(): void {
    this.hands.tops.stand(this.isPrinting);
    this.keep();
    this.picture?.move();
    this.drawNow();
  }

  // --- what happens around a page

  private listen(): void {
    const { root, sheets, faces, forced } = this;
    const { signal } = this.over;
    const scrolled = ({ target }: Event): void => {
      // A long text in a field scrolls as well, and the field shows that by itself.
      const isBox = target instanceof Element && !(target instanceof HTMLInputElement);
      if (isBox && this.arrival.scrolled(this, target)) {
        this.picture?.gliding.scroll();
        this.draw();
      }
    };
    root.addEventListener("scroll", scrolled, { signal, capture: true, passive: true });
    for (const name of ["load", "error"]) {
      root.addEventListener(name, faces.take, { signal, capture: true });
    }
    sheets.night.addEventListener("change", () => this.changeSkin(), { signal });
    forced.addEventListener("change", () => this.frame(), { signal });
    document.fonts.addEventListener("loadingdone", () => this.onFonts(), { signal });
    window.addEventListener("beforeprint", () => this.print(true), { signal });
    window.addEventListener("afterprint", () => this.print(false), { signal });
  }
  private onFonts(): void {
    this.keep();
    this.renew();
  }
  private lose(event: Event): void {
    // Without this, it wouldn't come back.
    event.preventDefault();
    this.picture?.close();
    [this.painter, this.picture] = [undefined, undefined];
    this.turn(false);
  }
  /** The HTML stays, and its style sheets know both sides already. */
  private changeSkin(): void {
    this.update();
    const { sheets, page, skin, arrival } = this;
    // Its picture begins anew. So whatever is on its way there has arrived, and nobody holds on to it elsewhere.
    this.picture?.gliding.rest();
    this.twin.wear(sheets.pageIn(page, skin), () => undefined, arrival.rest.look(this));
    this.renew();
  }
  /** On paper, words are better than a picture of them, and scrolling boxes open to their full height. */
  private print(isPrinting: boolean): void {
    if (isPrinting) {
      this.scrollBack ??= this.sheets.keepScrolled();
    }
    this.isPrinting = isPrinting;
    this.drawNow();
    if (isPrinting) {
      this.faces.measure();
      this.hasCome = true;
      this.look();
    } else if (this.scrollBack) {
      this.scrollBack();
      this.scrollBack = undefined;
      this.drawNow();
    }
  }

  close(): void {
    this.opened.close();
    this.arrival.close();
    this.over.abort();
    this.hands.tops.end();
    this.watcher.disconnect();
    cancelAnimationFrame(this.asked);
    clearTimeout(this.retry);
    this.picture?.close();
    // It may not have been ready yet, and nobody waits for it now.
    this.painter?.close();
    [this.picture, this.painter] = [undefined, undefined];
    this.canvas.remove();
    this.faces.close();
    this.sheets.color(true);
  }
}
