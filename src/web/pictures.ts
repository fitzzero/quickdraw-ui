// How letters become shapes: a picture of each line, drawn by the browser's own 2D canvas. It's the only
// file that knows. Another way goes in here, and into how the painter takes pictures over. What code gives to a picture
// goes the same way: one more piece, as large as on the screen.
import { fitted } from "#engine/face";
import { TIE } from "#engine/places";
import type { Piece, Rect, Shapes } from "#engine/shape";
import type { Color, Letters } from "#skin/skin";
import { css } from "#twin/color";
import type { Loaded, Size } from "#web/loaded";
import type { Cut } from "#web/ruler";
import { Shelves } from "#web/shelves";

/** A line of words, with everything that its picture depends on. */
export interface Words {
  readonly words: string;
  readonly letters: Letters;
  readonly ink: Color;
  readonly isRtl?: boolean;
  readonly cuts?: readonly Cut[] | undefined;
}
/** Where a line goes. Everything counts in pixels of the page. */
export interface Spot {
  /** Where its first letter begins. */
  readonly x: number;
  /** The top of the line. */
  readonly y: number;
  readonly place: number;
  /** What doesn't fit in here is cut off. */
  readonly room?: number;
}
/** A picture, with everything that its piece depends on. */
export interface Shown {
  readonly src: string;
  readonly loaded: Loaded;
  readonly rect: Rect;
  readonly round: number;
  readonly isWhole: boolean;
}
interface Picture {
  readonly piece: Piece;
  /** From the picture's corner to where the first letter begins, and to the line that it stands on. */
  readonly left: number;
  readonly up: number;
  readonly number: number;
  readonly isColor: boolean;
  readonly isOnWhite: boolean;
}
export const fontOf = ({ font, size, weight }: Letters): string => `${weight} ${size}px ${font}`;
/** Everything that says how letters look. */
const typeOf = (letters: Letters): string =>
  `${fontOf(letters)}|${letters.track ?? 0}|${letters.caps ?? false}`;
/** Signs that bring colors of their own, and can't be drawn as a mask. */
const COLOR = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3\ufe0f]/u;
/** Whether an ink is dark enough that a browser thins its letters on light ground. */
export function isDarkInk(ink: Color): boolean {
  const red = (ink >>> 24) & 255;
  const green = (ink >>> 16) & 255;
  const blue = (ink >>> 8) & 255;
  return red * 2126 + green * 7152 + blue * 722 < 1_280_000;
}

export class Pictures {
  /** Which pieces of the store the painter doesn't have yet. */
  readonly fresh: Piece[] = [];
  /** The number of the oldest picture that was used since somebody set this. */
  oldest = 1;
  readonly store = document.createElement("canvas");
  private readonly host = document.createElement("div");
  private readonly root: HTMLElement;
  private readonly density: number;
  /** How many pixels of the screen one of the page has. */
  private readonly scale: number;
  private readonly shelves: Shelves;
  private readonly context: CanvasRenderingContext2D;
  private readonly known = new Map<string, Picture>();
  private readonly bases = new Map<string, number>();
  private readonly lang: string;
  private isMounted = false;

  /** `zoom` is how much a page around this one makes it bigger or smaller. */
  constructor(root: HTMLElement, density: number, zoom: number) {
    this.root = root;
    this.lang = root.closest("[lang]")?.getAttribute("lang") ?? "";
    this.density = density;
    this.scale = density * zoom;
    this.shelves = new Shelves(WIDE, storeHigh(root, this.scale));
    [this.store.width, this.store.height] = [this.shelves.wide, this.shelves.high];
    this.host.hidden = true;
    this.host.attachShadow({ mode: "closed" }).append(this.store);
    // Where a browser draws letters on a graphics card, reading them back is slow.
    const options = { willReadFrequently: true };
    this.context = this.store.getContext("2d", options) as CanvasRenderingContext2D;
  }
  get next(): number {
    return this.shelves.next;
  }
  get gone(): number {
    return this.shelves.gone;
  }
  close(): void {
    this.host.remove();
    this.isMounted = false;
  }

  wideOf(words: string, letters: Letters): number {
    this.set(letters);
    return this.context.measureText(this.said(words, letters)).width;
  }
  private set(letters: Letters): void {
    const { context } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.font = fontOf(letters);
    context.letterSpacing = `${letters.track ?? 0}px`;
  }
  /** Capitals follow the language of the page, as in CSS: a Turkish i keeps its dot. */
  private said(words: string, { caps = false }: Letters): string {
    if (!caps) {
      return words;
    }
    try {
      return words.toLocaleUpperCase(this.lang || undefined);
    } catch {
      // Whoever wrote that page gave it a language that there isn't.
      return words.toUpperCase();
    }
  }
  put(line: Words, { x, y, place, room }: Spot, shapes: Shapes): void {
    if (line.words === "" || (line.ink & 255) === 0) {
      return;
    }
    const { scale } = this;
    // Letters can begin between two pixels. A browser rounds each of them by itself, so this has to
    // be exact. Layout counts in 64ths as well.
    const whole = Math.floor(x * scale + 0.001);
    const picture = this.pictureOf(line, Math.round((x * scale - whole) * 64) / 64);
    const { piece, left, up, isColor, isOnWhite } = picture;
    this.oldest = Math.min(this.oldest, picture.number);
    const most = room === undefined ? piece.wide : left + Math.round((x + room) * scale) - whole;
    const wide = Math.max(0, Math.min(piece.wide, most));
    const rect = {
      x: (whole - left) / scale,
      y: y + (this.baseOf(line.letters) - up) / scale,
      wide: wide / scale,
      high: piece.high / scale,
    };
    const mask = isColor ? undefined : { ink: line.ink, isOnWhite };
    shapes.picture(rect, { ...piece, wide }, place, mask);
  }

  /** Puts a picture on the list, on exactly the pixels that its box has. */
  show(shown: Shown, place: number, shapes: Shapes): void {
    const { scale } = this;
    const { src, rect, round, isWhole } = shown;
    const { x, y } = rect;
    const from = (at: number): number => Math.floor(at * scale + 0.5 + TIE);
    const [wide, high] = [from(x + rect.wide) - from(x), from(y + rect.high) - from(y)];
    if (wide < 1 || high < 1) {
      return;
    }
    const key = `${wide}|${high}|${round}|${isWhole}|${src}`;
    const { piece, number } = this.kept(key, () => this.paint(shown, { wide, high }));
    this.oldest = Math.min(this.oldest, number);
    shapes.picture({ x, y, wide: wide / scale, high: high / scale }, piece, place);
  }
  private paint({ loaded, round, isWhole }: Shown, size: Size): Picture {
    const { context, scale } = this;
    const { piece, number } = this.shelves.add(size.wide, size.high);
    const { u, v, wide, high } = piece;
    const goal = fitted(size, loaded, isWhole);
    context.save();
    context.setTransform(1, 0, 0, 1, u, v);
    context.clearRect(0, 0, wide, high);
    clipTo(context, piece, round * scale);
    drawInto(context, loaded, goal);
    context.restore();
    this.hand(piece);
    return { ...ALONE, piece, number };
  }

  private pictureOf(line: Words, part: number): Picture {
    const { words, letters, ink, isRtl = false } = line;
    const isColor = COLOR.test(words);
    const isOnWhite = isDarkInk(ink);
    const kind = isColor ? `c:${ink}` : isOnWhite ? "w" : "b";
    const key = `${typeOf(letters)}|${kind}|${part}|${isRtl}|${words}`;
    return this.kept(key, () => this.draw(line, part, isColor, isOnWhite));
  }
  private kept(key: string, make: () => Picture): Picture {
    const before = this.known.get(key);
    if (before) {
      return before;
    }
    const now = make();
    for (const [other, { number }] of this.known) {
      if (number >= this.gone) {
        break;
      }
      this.known.delete(other);
    }
    this.known.set(key, now);
    return now;
  }
  private draw(
    { words, letters, ink, isRtl = false, cuts }: Words,
    part: number,
    isColor: boolean,
    isOnWhite: boolean,
  ): Picture {
    const { context, scale } = this;
    this.mount();
    this.set(letters);
    context.textAlign = "left";
    context.direction = isRtl ? "rtl" : "ltr";
    const size = context.measureText(this.said(words, letters));
    // Letters can be a pixel bigger than a browser says, and nothing of the next picture may shine in.
    const edge = Math.ceil(scale) + 1;
    const left = Math.ceil(Math.max(0, size.actualBoundingBoxLeft) * scale) + edge;
    const up = Math.ceil(size.actualBoundingBoxAscent * scale) + edge;
    const right = Math.max(size.actualBoundingBoxRight, size.width);
    const { piece, number } = this.shelves.add(
      left + Math.ceil(right * scale) + edge + 1,
      up + Math.ceil(size.actualBoundingBoxDescent * scale) + edge,
    );
    const { u, v, wide, high } = piece;
    if (isColor) {
      context.clearRect(u, v, wide, high);
      context.fillStyle = css(ink);
    } else {
      context.fillStyle = isOnWhite ? "#fff" : "#000";
      context.fillRect(u, v, wide, high);
      context.fillStyle = isOnWhite ? "#000" : "#fff";
    }
    context.save();
    context.beginPath();
    context.rect(u, v, wide, high);
    context.clip();
    // Letters have the size that they have on the page, and the canvas is scaled. Apple's font has
    // other gaps at three times the size.
    context.setTransform(scale, 0, 0, scale, u + left + part, v + up);
    for (const [from, to, x] of cuts ?? [[0, words.length, 0] as const]) {
      context.fillText(this.said(words.slice(from, to), letters), x, 0);
    }
    context.restore();
    this.hand(piece);
    return { piece, left, up, number, isColor, isOnWhite };
  }
  /** A canvas outside the page smooths letters more boldly on a Mac than `.qd` itself does. */
  private mount(): void {
    if (this.isMounted) {
      return;
    }
    this.isMounted = true;
    const { root, store, host } = this;
    const smooth = getComputedStyle(root).getPropertyValue("-webkit-font-smoothing");
    const value = smooth === "" ? "antialiased" : smooth;
    store.style.cssText = `-webkit-font-smoothing:${value};-moz-osx-font-smoothing:grayscale`;
    store.lang = this.lang;
    root.ownerDocument.head?.append(host);
  }
  /** Neighbors go to the painter together. */
  private hand(piece: Piece): void {
    const last = this.fresh.at(-1);
    if (last && last.v === piece.v && last.u + last.wide === piece.u) {
      const high = Math.max(last.high, piece.high);
      this.fresh[this.fresh.length - 1] = { ...last, wide: last.wide + piece.wide, high };
    } else {
      this.fresh.push(piece);
    }
  }

  /**
   * How far below the top of its line a font stands. Every browser rounds this its own way, so we ask.
   * Only on a page that is shown smaller than it is, none of them rounds.
   */
  private baseOf(letters: Letters): number {
    const { density, scale, bases } = this;
    const key = `${fontOf(letters)}/${letters.line}`;
    const known = bases.get(key);
    if (known !== undefined) {
      return known;
    }
    const base = measureBase(this.root, letters) * density;
    bases.set(key, scale === density ? Math.round(base) : base);
    return this.baseOf(letters);
  }
}

/** What a picture has nothing to say about, because only letters need that. */
const ALONE = { left: 0, up: 0, isColor: true, isOnWhite: false };
/** Whatever is drawn from here on ends at these round corners. */
function clipTo(context: CanvasRenderingContext2D, { wide, high }: Piece, round: number): void {
  const corner = Math.min(round, wide / 2, high / 2);
  context.beginPath();
  context.moveTo(corner, 0);
  context.arcTo(wide, 0, wide, high, corner);
  context.arcTo(wide, high, 0, high, corner);
  context.arcTo(0, high, 0, 0, corner);
  context.arcTo(0, 0, wide, 0, corner);
  context.clip();
}
/** All four sides on whole pixels, as browsers do it. */
function drawInto(context: CanvasRenderingContext2D, loaded: Loaded, goal: Rect): void {
  const { image, by } = loaded;
  const [left, top] = [Math.round(goal.x), Math.round(goal.y)];
  const right = Math.round(goal.x + goal.wide);
  const bottom = Math.round(goal.y + goal.high);
  const [wide, high] = [Math.max(1, right - left), Math.max(1, bottom - top)];
  context.beginPath();
  context.rect(left, top, wide, high);
  context.clip();
  const [across, down] = [wide * by.wide, high * by.high];
  let from: CanvasImageSource = image;
  // Whoever sets this where nobody knows it only gives the context something that looks as if.
  if ("imageSmoothingQuality" in context) {
    context.imageSmoothingQuality = "high";
  } else {
    from = halved(loaded, across, down);
  }
  context.drawImage(from, left - (across - wide) / 2, top - (down - high) / 2, across, down);
}
/**
 * However much smaller a picture gets, Firefox only looks at four of its pixels for each of the new ones, and what lies
 * between those is lost. So there it goes by halves, until that is enough.
 */
function halved({ image, wide, high }: Loaded, across: number, down: number): CanvasImageSource {
  let from: CanvasImageSource = image;
  let [w, h] = [wide, high];
  while (w > across * 2 && h > down * 2) {
    [w, h] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const half = document.createElement("canvas");
    [half.width, half.height] = [w, h];
    half.getContext("2d", { willReadFrequently: true })?.drawImage(from, 0, 0, w, h);
    from = half;
  }
  return from;
}

const WIDE = 4096;
/** Enough for every line of a screen full of words, and some more. */
function storeHigh({ clientWidth, clientHeight }: HTMLElement, scale: number): number {
  const pixels = clientWidth * clientHeight * scale * scale;
  return Math.min(4096, Math.max(1024, Math.ceil((pixels * 1.25) / WIDE)));
}
function measureBase(root: HTMLElement, letters: Letters): number {
  const probe = document.createElement("div");
  const { size, weight, line, font } = letters;
  probe.style.cssText = `position:absolute;visibility:hidden;top:0;left:0;font:${weight} ${size}px/${line}px ${font}`;
  const mark = document.createElement("i");
  // An empty one stands on the line.
  mark.style.display = "inline-block";
  probe.append(mark);
  root.append(probe);
  const below = mark.getBoundingClientRect().bottom - probe.getBoundingClientRect().top;
  probe.remove();
  return below;
}
