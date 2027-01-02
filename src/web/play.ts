// Runs a page. First it's HTML, which the browser lays out and draws. As soon as the engine can, it draws
// the same page below, and the HTML stays on top of it, see-through. Without a graphics card, or when
// it goes away, the HTML is the page.
import { Angles, lying } from "#web/angles";
import { Arrival, PageSize, Paper, type PagePlace } from "#web/arrive";
import { Easel, Foreign, type WebPainter } from "#web/easel";
import { Faces } from "#web/faces";
import { Hands, type Stage } from "#web/hands";
import type { Now, Picture, Touched } from "#web/picture";
import type { Begin, Filled, Opened, Playing, PlayOptions, ShowOptions, Skin } from "#web/playing";
import { Sheets } from "#web/sheets";
import { type Follow, stay } from "#web/stay";
import { type Change, type Spot, Twin } from "#web/twin";

/** So many rows of a long list come with each frame in which nothing else happens. */
const MORE = 6;

const NOBODY: Touched = { hovered: [], held: undefined };
/** No box has another address than before. */
const SAME: Follow = (path) => path;
export class Player implements Stage {
  twin: Twin;
  private readonly root: HTMLElement;
  private readonly options: PlayOptions;
  private skin: Skin;
  private readonly easel: Easel;
  private readonly sheets: Sheets;
  private readonly hands: Hands;
  private readonly over = new AbortController();
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly angles: Angles;
  /** Somebody gives everything colors of their own, so that they can read it. */
  private readonly forced = matchMedia("(forced-colors: active)");
  private readonly paper: Paper;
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
  private picture: Picture | undefined;
  /** What a hand does. Every new picture hears of it from here, because a browser says it only once. */
  private touched = NOBODY;
  /** The page looks different than in the last picture. */
  private isDue = true;
  /** And not only by what a hand does. So the mouse can be on something else now, and not every browser says so. */
  private isOther = true;
  private isPlain: boolean;
  private isDrawn = false;
  readonly faces: Faces;
  /** Somebody else has written into the page, and only the browser can draw that. */
  private readonly foreign: Foreign;
  /** A picture that code gives has come, and the page doesn't show it yet. */
  private hasCome = false;
  /** For which density, and for which zoom, the picture is made. */
  private made = "";
  private asked = 0;

  constructor(root: HTMLElement, start: Begin, options: PlayOptions) {
    [this.root, this.options, this.skin] = [root, options, options.skin];
    this.isPlain = options.isPlain ?? false;
    // Somebody can want other letters at any moment. Every box keeps its element then.
    const inSize = (): unknown => this.isOn(this.page) || this.follow(this.page);
    this.sheets = new Sheets(root, inSize);
    this.size = new PageSize(root);
    this.arrival = new Arrival(root, this.size);
    this.easel = this.newEasel();
    this.angles = new Angles(options.isFlat ?? false, this.calm);
    const come = (): void => {
      // Many can come at the same moment. All of them are there with the next frame.
      this.hasCome = true;
      this.ask();
    };
    this.faces = new Faces(root, come, options.checks, this);
    root.classList.add("qd");
    this.opened = start(this.outdate);
    this.page = this.sheets.begin(this.opened.show());
    this.twin = this.open(this.page);
    this.faces.stand(options.at);
    root.prepend(this.easel.canvas);
    this.hands = new Hands(root, this, this.over.signal);
    this.hands.tops.settle(true);
    this.arrival.start(options.at, this.twin, this.page.drawing);
    this.arrive(false);
    this.hands.tops.stand();
    this.hands.catchUp(this.over.signal);
    this.faces.sketched?.show(false, performance.now(), this.angles.isFlat);
    this.foreign = new Foreign(root, this, () => {
      this.faces.checks?.others(this.twin.part);
      this.frame();
    });
    const turn = (): void => {
      this.hasCome = true;
      this.drawNow();
    };
    this.paper = new Paper(this.sheets, this.faces, turn, this.over.signal);
    this.listen();
    this.watcher.observe(root);
    this.easel.prepare(() => this.faces.checks?.begin(this.twin.part, root));
    // A build only writes for the usual ones. In other letters, a row is known by its number. So that comes before anything on it changes.
    inSize();
  }

  // --- the page

  private open(page: Filled): Twin {
    this.sheets.open(page, this.skin);
    this.faces.lie(page.behind);
    const shown = this.sheets.pageIn(page, this.skin);
    const twin = new Twin(this.root, shown, page.values, this.faces, this.size.zoom);
    this.angles.tell(twin, this.size.wide);
    // It begins with the first rows of a long list. One may see others, or more of them.
    twin.reach();
    twin.fields.fit();
    twin.showTabs();
    return twin;
  }
  /** `isAnew` says that its state begins anew. */
  show(start: Begin, { to, at, skin = this.skin }: ShowOptions, isAnew: boolean): void {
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
  /** Whether this page is there already, in letters as large as somebody wants them. */
  private isOn({ drawing, screen }: Filled): boolean {
    const { page, sheets } = this;
    return drawing === page.drawing && screen === page.screen && sheets.isInSize;
  }
  /** The same page, also when it's one of another drawing. */
  private isHere({ screen }: Filled, to = SAME): boolean {
    return screen === to(this.page.screen);
  }
  place(): PagePlace {
    this.update();
    return this.atRest(() => this.arrival.placeOn(this.twin, this.page.drawing));
  }
  atRest<T>(then: () => T): T {
    return this.picture ? this.picture.gliding.atRest(then) : lying(this.twin, then);
  }
  flat<T>(then: () => T): T {
    return this.picture ? this.picture.gliding.leaning.flat(then) : lying(this.twin, then);
  }
  setFlat(isFlat: boolean): void {
    this.angles.isAsked = isFlat;
    this.stand();
  }
  /** Lets everything stand at its angle, or lie flat. */
  private stand(): void {
    this.angles.tell(this.twin, this.size.wide);
    this.drawNow();
  }
  /** Something came in. With the next frame, the page shows it, whatever else comes until then. */
  private readonly outdate = (): void => {
    this.isOld = true;
    this.ask();
  };
  update(): void {
    if (this.isOld) {
      this.isOld = false;
      const { typed, hasColor } = this.twin.fields;
      if (!typed && !hasColor && !(this.isDue && this.isDrawn)) {
        // Nothing is left to do for the next frame, unless there is after this.
        cancelAnimationFrame(this.asked);
        this.asked = 0;
      }
      this.follow(this.opened.show());
    }
  }
  /** `at` says that somebody comes to this page. Without it, only what it shows has changed, or its drawing. */
  private follow(page: Filled, { to, at }: ShowOptions = {}): void {
    const { arrival, twin, page: last } = this;
    const [isSame, isHere] = [this.isOn(page), this.isHere(page, to)];
    this.hands.onward.look(isHere, at !== undefined);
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
      this.faces.lie(page.behind, change);
      this.picture?.follow(change);
    } else if (isHere) {
      this.redraw(page, to);
    } else {
      this.write(page);
    }
    this.faces.stand(at);
    if (this.hands.settle()) {
      this.ask();
    }
    this.arrive(!change || change.isMoved || change.parts.size > 0);
    if (change) {
      glide?.(change.isMoved);
    }
    // Last of all, because everything else has its place by then.
    this.hands.tops.stand();
    if (!isSame) {
      // Only now, so nobody sees it anywhere else first.
      this.renew();
    }
  }
  grow(spot: Spot): void {
    const { fields } = this.twin;
    if (!fields.grows(spot)) {
      return;
    }
    fields.note(spot);
    const hasGrown = fields.hasGrown();
    if (hasGrown) {
      this.picture?.move(this.now(performance.now()));
      this.draw();
    }
    this.arrival.rest.typed(this, fields.elementAt(spot.part, spot.at), hasGrown);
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
  /** Something around the page has given it another shape, or another font has come. One still sees the same. */
  private keep(isOtherFont = false): void {
    this.twin.zoom = this.size.zoom;
    this.angles.tell(this.twin, this.size.wide);
    this.twin.fields.fit(isOtherFont);
    this.twin.fitLists();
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
    const { twin } = this;
    twin.elementAt(twin.part, 0).remove();
    this.takeOver(page);
  }
  /** The same page in another drawing. */
  private redraw(page: Filled, to = SAME): void {
    const { sheets, skin } = this;
    const next = sheets.pageIn(page, skin, sheets.letters.by);
    const settle = stay(this.twin, next, page.values, to);
    this.takeOver(page);
    settle(this.twin);
    this.hands.look();
  }
  /** What stands in the element is this page from now on, or nothing yet. */
  private takeOver(page: Filled): void {
    this.hands.tops.tip.hide();
    this.sheets.close();
    this.picture?.close();
    this.picture = undefined;
    this.twin = this.open(page);
    this.twin.isForeign = this.foreign.isHere;
    // Its boxes are others, and a browser says anew what the mouse is on.
    this.touched = NOBODY;
    this.sheets.color(!this.isDrawn);
  }

  // --- the picture

  private newEasel(): Easel {
    const model = {
      isPlain: () => this.isPlain || this.foreign.isHere || this.forced.matches,
      program: () => this.skin.flesh?.program,
      begin: () => this.faces.sketched?.begin(this.light),
      frame: () => this.frame(),
      repaint: () => this.drawNow(),
      pause: () => {
        if (!this.easel.painter) {
          [this.picture] = [undefined, this.picture?.close()];
        }
        [this.isDue] = [true, this.turn(false), this.ask()];
      },
    };
    return new Easel(model, this.over.signal);
  }
  change({ part }: Pick<Spot, "part">): void {
    this.picture?.redraw(part);
    this.draw();
  }
  followChange(change: Change, moveStanding = false): void {
    this.picture?.follow(moveStanding ? { ...change, isMoved: true } : change);
    if (change.parts.size > 0 || change.isMoved || moveStanding) {
      this.draw();
    }
  }
  touch(now: Partial<Touched>): void {
    this.touched = { ...this.touched, ...now };
    if (this.picture?.touch(this.touched)) {
      this.draw(false);
    }
  }
  before(): void {
    this.arrival.rest.before(this);
  }
  check(spot: Spot): void {
    const { fields } = this.twin;
    if (fields.isTyped(spot)) {
      fields.typed = spot;
      this.ask();
    }
  }
  /**
   * Draws with the next frame of the screen. When the browser does that, rows may be missing all the same, or a menu has to
   * go along with its button, and what code draws with the boxes around it.
   */
  private draw(isOther = true): void {
    [this.isDue, this.isOther] = [true, this.isOther || isOther];
    const { faces, twin, hands } = this;
    if (this.isDrawn || twin.isLong || hands.tops.isStanding || faces.sketched) {
      this.ask();
    }
  }
  ask(): void {
    if (this.asked === 0) {
      this.asked = requestAnimationFrame((time) => this.frame(time));
    }
  }
  /** Not only with the next frame. */
  private drawNow(): void {
    [this.isDue, this.isOther] = [true, true];
    this.frame();
  }
  /** `time` says that this is a frame of the screen, and when it began. */
  private frame(time?: number): void {
    // This one has come. So whatever fails in here, the next change gets another one.
    this.asked = time === undefined ? this.asked : 0;
    this.update();
    this.hands.typing.settle();
    this.look();
    const { twin, canDraw } = this;
    const { painter } = this.easel;
    const at = time ?? performance.now();
    this.glide(at);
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
    this.hands.tops.stand(this.paper.isNow);
    if (painter && isDrawing) {
      this.paint(painter, at);
    }
    this.turn(canDraw);
    this.faces.sketched?.show(canDraw, at, this.angles.isFlat, this.paper.isNow);
    this.hands.onward.seat();
    if (isWaiting || this.isDue) {
      this.ask();
    }
  }
  private rows(isQuiet: boolean): boolean {
    return this.paper.isNow ? (this.twin.showAll(), false) : this.twin.reach(isQuiet ? MORE : 0);
  }
  private paint(painter: WebPainter, at: number): void {
    const picture = this.pictureNow();
    // The mouse may be on something else by then, and that is one more picture.
    this.isDue = picture.draw(painter, this.now(at), () => this.hands.lookAgain()) || this.isDue;
    if (!this.isDrawn) {
      // With its own colors, the browser lays a button that nobody can use lower. So they go before anybody asks where a box is.
      this.sheets.color(false);
    }
    const { checks, sketched } = this.faces;
    checks?.picture(this.twin.part, picture.placeOf, sketched?.lies);
  }
  /** Whatever is on its way goes on, and then the mouse is on another row. Nothing gets stuck where it was. */
  private glide(time: number): void {
    if (this.canDraw) {
      const isOther = this.picture?.gliding.step(time) || this.isOther;
      this.isOther = false;
      if (isOther && this.skin.flesh) {
        this.hands.look();
      }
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
    const [{ wide, high, corner }, seen] = [this.size, this.hands.tops.seen()];
    const [isCalm, { isFlat }] = [this.calm.matches, this.angles];
    return { wide, high, corner, seen, time, isCalm, isFlat };
  }
  /** Whether the engine can draw the page right now, and nobody wants the browser to do it. */
  private get canDraw(): boolean {
    const isAsked = !this.isPlain && !this.paper.isNow && !this.forced.matches;
    const isShown = isAsked && !this.foreign.isHere && this.size.isSeen;
    const isReady = isShown && this.easel.painter?.isReady() === true;
    // What the browser shows already stays until the engine shows it, too.
    return isReady && (this.isDrawn || !this.faces.isAhead);
  }
  /** The picture for what the screen is like right now. */
  private pictureNow(): Picture {
    const [{ twin }, density] = [this, devicePixelRatio];
    const made = `${density} ${twin.zoom}`;
    if (!this.picture || this.made !== made) {
      this.picture?.close();
      this.picture = this.easel.newPicture(twin, density, this.touched);
      this.made = made;
    }
    this.size.fit(this.easel.canvas, density * twin.zoom);
    return this.picture;
  }
  /** Passes the page to the engine, or back to the browser. */
  private turn(isDrawn: boolean): void {
    if (this.isDrawn === isDrawn) {
      return;
    }
    [this.isDrawn, this.isOther] = [isDrawn, true];
    if (!isDrawn) {
      // Where the browser draws, nothing is ever on its way.
      this.picture?.rest();
    }
    this.easel.canvas.hidden = !isDrawn;
    this.sheets.color(!isDrawn);
    this.options.onDrawn?.(isDrawn);
  }

  /** Everything that the picture knows is out of date. The new one is there before anybody sees the page. */
  private renew(): void {
    [this.picture] = [undefined, this.picture?.close()];
    this.drawNow();
  }
  wear(skin: Skin, { from }: Parameters<Playing["wear"]>[1] = {}): void {
    this.update();
    const { twin, sheets, picture, page, arrival } = this;
    if (!sheets.keeps(twin.page, skin)) {
      this.rebuildFor(skin);
      return;
    }
    const { painter } = this.easel;
    // Two looks know the same way when one can glide into the other, also if only one of them has things that lean.
    const isKin = skin.flesh?.newChange === this.skin.flesh?.newChange;
    const goesOn = this.isDrawn && isKin && !this.calm.matches;
    if (goesOn && painter) {
      picture?.leave(this.now(performance.now()), painter, from);
    }
    // What one sees goes on from here to the other skin, and whatever was on its way is part of that.
    picture?.gliding.rest();
    const dye = (): void => sheets.change(page, skin, !this.isDrawn);
    twin.wear(sheets.pageIn(page, skin), dye, arrival.rest.look(this));
    this.angles.tell(twin, this.size.wide);
    picture?.wear();
    this.use(skin, goesOn);
    arrival.rest.wait(this);
    this.draw();
  }
  /** Whatever comes from now on wears this skin. `goesOn` says that the page glides there from the one before. */
  private use(skin: Skin, goesOn = false): void {
    [this.skin] = [skin, this.easel.use(skin.flesh?.program, goesOn)];
  }
  private rebuildFor(skin = this.skin): void {
    this.sheets.drop();
    this.use(skin);
    this.follow(this.page);
  }
  readonly light: WebPainter["light"] = (program) => this.easel.light(program);
  readonly mark: Sheets["mark"] = (kit) => this.sheets.mark(kit);
  readonly refresh = (): void => {
    this.isDue = true;
    this.ask();
  };
  setPlain(isPlain: boolean): void {
    this.isPlain = isPlain;
    this.easel.start(true);
    this.frame();
  }
  measure(): void {
    this.hands.tops.stand(this.paper.isNow);
    this.keep();
    this.picture?.move();
    this.drawNow();
    this.hands.tops.tip.sync();
  }

  // --- what happens around a page

  private listen(): void {
    const { root, sheets, faces, forced, calm } = this;
    const { signal } = this.over;
    const scrolled = ({ target }: Event): void => {
      this.hands.tops.tip.hide();
      const isBox = target instanceof Element && !target.matches("input,textarea,select");
      const spot = this.twin.fields.rolled(target);
      if (spot) {
        this.change(spot);
      } else if (isBox && this.arrival.scrolled(this, target)) {
        this.picture?.gliding.scroll();
        this.draw();
      }
    };
    root.addEventListener("scroll", scrolled, { signal, capture: true, passive: true });
    for (const name of ["load", "error"]) {
      root.addEventListener(name, faces.take, { signal, capture: true });
    }
    sheets.night.addEventListener("change", () => this.changeSkin(), { signal });
    forced.addEventListener("change", () => this.setPlain(this.isPlain), { signal });
    calm.addEventListener("change", () => this.stand(), { signal });
    document.fonts.addEventListener("loadingdone", () => (this.keep(true), this.renew()), {
      signal,
    });
  }
  /** The HTML stays, and its style sheets know both sides already. */
  private changeSkin(): void {
    this.update();
    const { sheets, page, skin, arrival, twin } = this;
    if (!sheets.keeps(twin.page, skin)) {
      this.rebuildFor();
      return;
    }
    // Its picture begins anew. So whatever is on its way there has arrived, and nobody holds on to it elsewhere.
    this.picture?.gliding.rest();
    this.twin.wear(sheets.pageIn(page, skin), () => undefined, arrival.rest.look(this));
    this.renew();
  }

  close(): void {
    [this.opened, this.arrival, this.foreign, this.sheets.letters, this.easel, this.faces].forEach(
      (part) => part.close(),
    );
    this.over.abort();
    this.hands.tops.end();
    this.watcher.disconnect();
    cancelAnimationFrame(this.asked);
    this.picture?.close();
    this.picture = undefined;
    this.sheets.end(this.page);
  }
}
