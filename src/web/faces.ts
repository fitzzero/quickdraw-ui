// The pictures that code gives to a page, such as faces. Each address is loaded once, however many boxes show it, and
// its picture is kept, so that a row that comes back into sight has it at once. Nobody asks again and again whether
// one has come. The browser says so. Until then, and when none comes, the HTML shows the same letter as the engine.
import type { Checks } from "#engine/checks";
import { faceOf, isTooLarge } from "#engine/face";
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import { imageHtml, imageOf, namesOf } from "#twin/html";
import { isThere, type Loaded, loadedFrom } from "#web/loaded";
import { setAll, type Twin } from "#web/twin";

/** What is known about an address. Without anything else, its picture is on its way. */
interface Known {
  loaded?: Loaded;
  isLost?: boolean;
  /** It would be there, if only its server let a page draw it. */
  isClosed?: boolean;
}
/** So many pixels are kept: a thousand faces that are 256 wide and high. */
const MOST = 1000 * 256 * 256;

export class Faces {
  /** Whoever wants to know why one of them doesn't come. */
  readonly checks: Checks | undefined;
  private readonly root: HTMLElement;
  private readonly onCome: () => void;
  private readonly known = new Map<string, Known>();
  private pixels = 0;
  private most = MOST;
  private isOver = false;
  /** Boxes that no drawing says a size of, and whether they're too large, as soon as the browser has said so. */
  private readonly open = new WeakMap<Element, boolean | undefined>();
  private readonly watcher = new ResizeObserver((all) => {
    for (const { target, borderBoxSize } of all) {
      const [{ inlineSize = 0, blockSize = 0 } = {}] = borderBoxSize;
      this.open.set(target, isTooLarge(inlineSize, blockSize));
    }
    this.onCome();
  });

  /** `onCome` hears that a box can show something else now than before. Then somebody has to `look`. */
  constructor(root: HTMLElement, onCome: () => void, checks: Checks | undefined) {
    [this.root, this.onCome, this.checks] = [root, onCome, checks];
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
      known.isClosed = this.checks !== undefined && (await isThere(src));
    }
    if (!this.isOver && (loaded || known.isClosed)) {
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
    const isHere = target.naturalWidth > 0;
    if (isHere && this.known.get(src)?.isLost) {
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
   * or doesn't come. Says whether that's something else now.
   */
  mark(twin: Twin, part: Part, cell: Cell): boolean {
    const { at, size } = cell;
    const box = twin.elementAt(part, at);
    const { src } = faceOf(part, cell) ?? {};
    if (src === undefined) {
      return setAll(box, { "data-picture": undefined });
    }
    if (size.some((one) => one < 0) && !this.open.has(box)) {
      this.open.set(box, undefined);
      this.watcher.observe(box);
    }
    const image = box.querySelector("img");
    if (image?.complete) {
      // It came before anybody could hear of it, as in a page that a build wrote.
      this.take({ target: image });
    }
    const { loaded, isClosed } = this.known.get(src) ?? {};
    const isLarge = this.open.get(box);
    if (isClosed || isLarge) {
      this.checks?.noPicture(part, at, isClosed ? "closed" : "large");
    }
    const canShow = this.open.has(box) ? isLarge === false : true;
    return setAll(box, { "data-picture": loaded && canShow ? "there" : "coming" });
  }
  /** Looks which of them are there by now, and gives back the parts of the page that show something else. */
  look(twin: Twin): ReadonlySet<Part> {
    const parts = new Set<Part>();
    for (const box of this.root.querySelectorAll("[data-picture]")) {
      const { part, at = 0 } = twin.boxAt(box) ?? {};
      const cell = part?.list.cells[at];
      if (part && cell && this.mark(twin, part, cell)) {
        parts.add(part);
      }
    }
    return parts;
  }

  /** From here on, the browser shows each of them by itself, once it's there. */
  close(): void {
    this.isOver = true;
    this.watcher.disconnect();
    this.known.clear();
    for (const box of this.root.querySelectorAll("[data-picture=coming]")) {
      box.removeAttribute("data-picture");
    }
  }
}
