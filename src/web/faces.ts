// The pictures that code gives to a page, such as faces. Each address is loaded once, however many boxes show it, and
// its picture is kept, so that a row that comes back into sight has it at once. Nobody asks again and again whether
// one has come. The browser says so. Until then, and when none comes, the HTML shows the same letter as the engine.
import type { Checks } from "#engine/checks";
import { faceOf, isTooLarge } from "#engine/face";
import type { Cell } from "#engine/page";
import { type OwnSketch, type Sketch, sketchOf } from "#engine/sketch";
import { imageHtml, imageOf, namesOf } from "#twin/html";
import { type Loaded, loadedFrom } from "#web/loaded";
import { setAll } from "#web/rows";
import type { Host, Sketched } from "#web/sketched";
import type { Change, Part, Twin } from "#web/twin";
import type { WebWatcher } from "#web/watcher";

/** What is known about an address. Without anything else, its picture is on its way. */
interface Known {
  loaded?: Loaded;
  isLost?: boolean;
  /** It would be there, if only its server let a page draw it. */
  isClosed?: boolean | undefined;
}
/** So many pixels are kept: a thousand faces that are 256 wide and high. */
const MOST = 1000 * 256 * 256;
/** The pictures that the browser shows already, while ours are still on their way. */
const SHOWN = "[data-picture=shown] img";
/** The boxes of all pictures that we don't have yet. */
const WAITING = "[data-picture=coming],[data-picture=shown]";

export class Faces {
  /** Whoever wants to know why one of them doesn't come. */
  readonly checks: WebWatcher | undefined;
  /** Who looks after what code draws by itself. They come along with the first sketch, so on a page without any, there's nobody. */
  sketched: Sketched | undefined;
  private readonly host: Host;
  private readonly root: HTMLElement;
  private readonly onCome: () => void;
  private readonly known = new Map<string, Known>();
  private pixels = 0;
  private most = MOST;
  private isOver = false;
  /** Boxes that no drawing says a size of, and whether they're too large, as soon as the browser has said so. */
  private readonly open = new WeakMap<Element, boolean | undefined>();
  /** Those of them that have another size since somebody has looked. */
  private readonly sized = new Set<Element>();
  private readonly watcher = new ResizeObserver((all) => {
    for (const { target, borderBoxSize } of all) {
      const [{ inlineSize = 0, blockSize = 0 } = {}] = borderBoxSize;
      this.open.set(target, isTooLarge(inlineSize, blockSize));
      this.sized.add(target);
    }
    this.onCome();
  });

  /** `onCome` hears that a box can show something else now than before. Then somebody has to `look`. */
  constructor(root: HTMLElement, onCome: () => void, checks: Checks | undefined, host: Host) {
    [this.root, this.onCome, this.checks] = [root, onCome, checks as WebWatcher | undefined];
    this.host = host;
  }

  /** The page or a row has taken its values. */
  took(part: Part): void {
    const { checks, host } = this;
    checks?.part(part);
    // All words that stand out have the same one.
    const kit = part.marks.find(Boolean)?.kit;
    if (kit) {
      host.mark(kit);
    }
  }

  // --- what code draws by itself

  /** Whoever looks after them, from the first sketch on. */
  private sketchedBy(sketch: Sketch | undefined): Sketched | undefined {
    const { kit } = (sketch ?? {}) as Partial<OwnSketch>;
    if (!this.sketched && kit?.player) {
      this.sketched = new (kit.player as typeof Sketched)(this.host, kit);
      this.sketched.begin(this.host.light);
    }
    return this.sketched;
  }
  /** What lies behind the page from here on. */
  lie(behind: Sketch | undefined, change?: Change): void {
    this.sketchedBy(behind)?.lie(behind, change);
  }
  /** The page is there. `at` says where somebody was on it before. */
  stand(at: Parameters<Sketched["stand"]>[0]): void {
    this.sketched?.stand(at);
  }
  /** Code has given something to this box. Says whether it draws that by itself. */
  private isSketched(part: Part, cell: Cell, box: HTMLElement): boolean {
    return this.sketchedBy(sketchOf(part, cell))?.follow(part, cell, box) === true;
  }

  // --- by their address

  /** The picture at this address, if it's there. Whoever asks first sends for it. */
  ask(src: string): Loaded | undefined {
    const known = this.known.get(src);
    if (!known) {
      void this.load(src);
    }
    return known?.loaded;
  }
  private async load(src: string): Promise<void> {
    const known: Known = {};
    this.known.set(src, known);
    const loaded = await loadedFrom(src);
    if (loaded) {
      known.loaded = loaded;
      this.pixels += loaded.wide * loaded.high;
      this.makeRoom();
    } else {
      known.isLost = true;
      known.isClosed = await this.checks?.isThere(src);
    }
    // One that the browser shows meanwhile gives way to its letter when we can't have it.
    const isNews = loaded !== undefined || known.isClosed === true || this.isShown(src);
    if (!this.isOver && isNews) {
      this.onCome();
    }
  }
  /** When there are too many, those go that no box on the page has. */
  private makeRoom(): void {
    if (this.pixels <= this.most) {
      return;
    }
    const images = [...this.root.querySelectorAll("img")];
    const shown = new Set(images.map((image) => image.getAttribute("src")));
    for (const [src, { loaded }] of this.known) {
      if (loaded && !shown.has(src)) {
        this.known.delete(src);
        this.pixels -= loaded.wide * loaded.high;
      }
    }
    // The page may need all that is left. Then the next one doesn't have to look for that again.
    this.most = Math.max(MOST, this.pixels * 2);
  }
  /**
   * The browser has one of them, so it's soon here as well. That can be one that didn't come before. And when it gets none,
   * somebody may want to know why.
   */
  readonly take = ({ target }: Pick<Event, "target">): void => {
    if (!(target instanceof HTMLImageElement)) {
      return;
    }
    const src = target.getAttribute("src") ?? "";
    const known = this.known.get(src);
    if (known && !known.isLost) {
      return;
    }
    const isHere = target.naturalWidth > 0;
    if (isHere) {
      this.known.delete(src);
    }
    if (isHere || this.checks) {
      this.ask(src);
    }
  };

  // --- in the HTML

  /** Brings a box in line with what code gives. Says whether it looks different. */
  follow(twin: Twin, part: Part, cell: Cell): boolean {
    const box = twin.elementAt(part, cell.at);
    const [before, now] = [box.querySelector("img"), imageOf(part, cell)];
    let isOther = setAll(box, namesOf(part, cell));
    if (before && now) {
      isOther = setAll(before, now) || isOther;
    } else if (before || now) {
      before?.remove();
      // Where a box shares the rest, what it shows stands one step further in.
      (box.firstElementChild ?? box).insertAdjacentHTML("beforeend", imageHtml(part, cell));
      isOther = true;
    }
    return this.mark(twin, part, cell) || isOther;
  }
  /**
   * Says at a box whether its picture is there. Until then, nobody sees what a browser shows for one that is on its way
   * or doesn't come. But when the browser has it already, as in a page that a build wrote, everybody goes on seeing it.
   * Says whether that's something else now.
   */
  mark(twin: Twin, part: Part, cell: Cell): boolean {
    const { at } = cell;
    const box = twin.elementAt(part, at);
    const { src } = faceOf(part, cell) ?? {};
    if (src === undefined) {
      // What code draws by itself is there at once.
      return setAll(box, {
        "data-picture": this.isSketched(part, cell, box) ? "there" : undefined,
      });
    }
    const { loaded, isClosed, isLost } = this.knownAt(box, src);
    const isLarge = this.isLargeAt(box, cell);
    if (isClosed || isLarge) {
      this.checks?.noPicture(part, at, isClosed ? "closed" : "large");
    }
    const image = box.querySelector("img");
    const isShown = !isLost && isLarge !== true && image?.complete && image.naturalWidth > 0;
    const isHere = loaded && isLarge === false;
    return setAll(box, { "data-picture": isHere ? "there" : isShown ? "shown" : "coming" });
  }
  /** A picture can have come before anybody heard of it, as in a page that a build wrote. */
  private knownAt(box: Element, src: string): Known {
    const image = this.known.has(src) ? undefined : box.querySelector("img");
    if (image?.complete) {
      this.take({ target: image });
    }
    return this.known.get(src) ?? {};
  }
  /** Where no drawing says how large a box is, the browser does, and until then nobody knows. */
  private isLargeAt(box: Element, { size }: Cell): boolean | undefined {
    if (size.every((one) => one >= 0)) {
      return false;
    }
    if (!this.open.has(box)) {
      this.open.set(box, undefined);
      this.watcher.observe(box);
    }
    return this.open.get(box);
  }
  /** Looks which of them are there by now, and gives back the parts of the page that show something else. */
  look(twin: Twin): ReadonlySet<Part> {
    const parts = new Set<Part>();
    const boxes = new Set(this.sized);
    this.sized.clear();
    // Hundreds can be waiting while one after the other comes. So this asks each of them only for its address.
    for (const image of this.root.querySelectorAll(`[data-picture=coming] img,${SHOWN}`)) {
      const { loaded, isClosed, isLost } = this.knownOf(image);
      const box = loaded || isClosed || isLost ? image.closest("[data-picture]") : null;
      if (box) {
        boxes.add(box);
      }
    }
    for (const box of boxes) {
      const { part, at = 0 } = twin.boxAt(box) ?? {};
      const cell = part?.list.cells[at];
      if (part && cell && this.mark(twin, part, cell)) {
        parts.add(part);
      }
    }
    return parts;
  }

  private knownOf(image: Element): Known {
    return this.known.get(image.getAttribute("src") ?? "") ?? {};
  }
  private isShown(src: string): boolean {
    return [...this.root.querySelectorAll(SHOWN)].some((one) => one.getAttribute("src") === src);
  }
  /** The browser shows a picture that the engine doesn't have yet. If that one drew the page now, it would be gone for a moment. */
  get isAhead(): boolean {
    return [...this.root.querySelectorAll(SHOWN)].some((one) => !this.knownOf(one).loaded);
  }

  /** Paper waits for nobody. So this asks how large all those boxes are of which the browser hasn't said it yet. */
  measure(): void {
    for (const box of this.root.querySelectorAll<HTMLElement>(WAITING)) {
      if (this.open.has(box) && this.open.get(box) === undefined) {
        this.open.set(box, isTooLarge(box.offsetWidth, box.offsetHeight));
        this.sized.add(box);
      }
    }
  }

  /** From here on, the browser shows each of them by itself, once it's there. */
  close(): void {
    this.isOver = true;
    this.sketched?.close();
    this.watcher.disconnect();
    this.known.clear();
    for (const box of this.root.querySelectorAll(WAITING)) {
      box.removeAttribute("data-picture");
    }
  }
}
