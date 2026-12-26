// How letters become shapes: a picture of each line, drawn by the browser's own 2D canvas. It's the only
// file that knows. Another way goes in here, and into how the painter takes pictures over.
import type { Piece, Shapes } from "#engine/shape";
import type { Color, Letters } from "#skin/skin";
import { css } from "#twin/css";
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
interface Picture {
  readonly piece: Piece;
  /** From the picture's corner to where the first letter begins, and to the line that it stands on. */
  readonly left: number;
  readonly up: number;
  readonly number: number;
}
export const fontOf = ({ font, size, weight }: Letters): string => `${weight} ${size}px ${font}`;

export class Pictures {
  /** Which pieces of the store the painter doesn't have yet. */
  readonly fresh: Piece[] = [];
  /** The number of the oldest picture that was used since somebody set this. */
  oldest = 1;
  readonly store = document.createElement("canvas");
  private readonly root: HTMLElement;
  private readonly density: number;
  /** How many pixels of the screen one of the page has. */
  private readonly scale: number;
  private readonly shelves: Shelves;
  private readonly context: CanvasRenderingContext2D;
  private readonly known = new Map<string, Picture>();
  private readonly bases = new Map<string, number>();

  /** `zoom` is how much a page around this one makes it bigger or smaller. */
  constructor(root: HTMLElement, density: number, zoom: number) {
    this.root = root;
    this.density = density;
    this.scale = density * zoom;
    this.shelves = new Shelves(WIDE, storeHigh(root, this.scale));
    [this.store.width, this.store.height] = [this.shelves.wide, this.shelves.high];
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

  wideOf(words: string, letters: Letters): number {
    this.context.setTransform(1, 0, 0, 1, 0, 0);
    this.context.font = fontOf(letters);
    return this.context.measureText(words).width;
  }
  put(line: Words, { x, y, place, room }: Spot, shapes: Shapes): void {
    if (line.words === "") {
      return;
    }
    const { scale } = this;
    // Letters can begin between two pixels. A browser rounds each of them by itself, so this has to
    // be exact. Layout counts in 64ths as well.
    const whole = Math.floor(x * scale + 0.001);
    const picture = this.pictureOf(line, Math.round((x * scale - whole) * 64) / 64);
    const { piece, left, up } = picture;
    this.oldest = Math.min(this.oldest, picture.number);
    const most = room === undefined ? piece.wide : left + Math.ceil(room * scale);
    const wide = Math.min(piece.wide, most);
    const rect = {
      x: (whole - left) / scale,
      y: y + (this.baseOf(line.letters) - up) / scale,
      wide: wide / scale,
      high: piece.high / scale,
    };
    shapes.picture(rect, { ...piece, wide }, place);
  }

  private pictureOf(line: Words, part: number): Picture {
    const { words, letters, ink, isRtl = false } = line;
    const key = `${fontOf(letters)}|${ink}|${part}|${isRtl}|${words}`;
    const before = this.known.get(key);
    if (before) {
      return before;
    }
    const now = this.draw(line, part);
    for (const [other, { number }] of this.known) {
      if (number >= this.gone) {
        break;
      }
      this.known.delete(other);
    }
    this.known.set(key, now);
    return now;
  }
  private draw({ words, letters, ink, isRtl = false, cuts }: Words, part: number): Picture {
    const { context, scale } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.font = fontOf(letters);
    context.textAlign = "left";
    context.direction = isRtl ? "rtl" : "ltr";
    context.fillStyle = css(ink);
    const size = context.measureText(words);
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
    context.clearRect(u, v, wide, high);
    context.save();
    context.beginPath();
    context.rect(u, v, wide, high);
    context.clip();
    // Letters have the size that they have on the page, and the canvas is scaled. Apple's font has
    // other gaps at three times the size.
    context.setTransform(scale, 0, 0, scale, u + left + part, v + up);
    for (const [from, to, x] of cuts ?? [[0, words.length, 0] as const]) {
      context.fillText(words.slice(from, to), x, 0);
    }
    context.restore();
    this.hand(piece);
    return { piece, left, up, number };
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
