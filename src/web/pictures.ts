// How letters become shapes: a picture of each line, drawn by the browser's own 2D canvas. It's the only
// file that knows. Another way goes in here, and into how the painter takes pictures over. What code gives to a picture
// goes the same way: one more piece, as large as on the screen.
import { fitted } from "#engine/face";
import { TIE } from "#engine/places";
import type { Piece, Rect, Shapes } from "#engine/shape";
import type { Color, Full, Letters } from "#skin/skin";
import { css } from "#twin/color";
import { inContext, RIGHT_TO_LEFT } from "#web/context";
import type { Loaded, Size } from "#web/loaded";
import { paintInto } from "#web/on-canvas";
import type { Cut, Lines } from "#web/ruler";
import { Shelves } from "#web/shelves";

/** A line of words, with everything that its picture depends on. */
export interface Words {
  readonly words: string;
  readonly letters: Letters;
  readonly ink: Color;
  readonly isRtl?: boolean;
  readonly cuts?: readonly Cut[] | undefined;
  /** They stand in a line of these letters, and so on the same height as all others there. Without this, it's a line of their own. */
  readonly on?: Letters | undefined;
}
/** Draws words of which some stand out, piece by piece. The first line goes into this spot. A hand can be on a link in them. */
export type PutWords = (
  pictures: Pictures,
  how: { readonly look: Full; readonly ink: Color; readonly lit?: Element | undefined },
  spot: Spot,
  shapes: Shapes,
) => void;
/** Where a line goes. Everything counts in pixels of the page. */
export interface Spot {
  /** Where its first letter begins. */
  readonly x: number;
  /** The top of the line. */
  readonly y: number;
  readonly place: number;
  /** What doesn't fit in here is cut off. */
  readonly room?: number;
  /** Pixels clipped off the left before the box starts (e.g. an RTL clamped line overflowing left). */
  readonly cut?: number;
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
  /** So many times finer than the screen the next words are drawn, because they lie on something that stands turned. */
  fine = 1;
  /** How far from a whole pixel of the screen the page begins, or the row, to which the next ones belong. */
  across = 0;
  down = 0;
  store = document.createElement("canvas");
  private readonly host = document.createElement("div");
  private readonly home: ShadowRoot;
  private readonly root: HTMLElement;
  private readonly density: number;
  /** How many pixels of the screen one of the page has. */
  readonly scale: number;
  private shelves: Shelves;
  private context: CanvasRenderingContext2D;
  /** So much smaller than on the screen a picture is kept. That's 1 for as long as there is room for all that one sees. */
  private coarse = 1;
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
    this.host.hidden = true;
    this.home = this.host.attachShadow({ mode: "closed" });
    this.context = this.open();
  }
  /** A new canvas for the shelves. The painter notices that it's another one, and begins anew as well. */
  private open(): CanvasRenderingContext2D {
    const { shelves, home } = this;
    this.store = document.createElement("canvas");
    [this.store.width, this.store.height] = [shelves.wide, shelves.high];
    home.replaceChildren(this.store);
    // Where a browser draws letters on a graphics card, reading them back is slow.
    const options = { willReadFrequently: true };
    return this.store.getContext("2d", options) as CanvasRenderingContext2D;
  }
  /**
   * All that one sees right now doesn't fit in here. So everything goes, and comes again with more room. When there is no
   * more to have, pictures are kept smaller than they are.
   */
  grow(): void {
    const { high, next } = this.shelves;
    this.shelves = new Shelves(WIDE, Math.min(HIGH, high * 2), next);
    this.known.clear();
    this.fresh.length = 0;
    if (high === HIGH) {
      this.coarse *= 2;
    } else {
      this.context = this.open();
      this.isMounted = false;
    }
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

  wideOf(words: string, letters: Letters, isRtl = false): number {
    this.set(letters, isRtl);
    return this.context.measureText(this.said(words, letters)).width;
  }
  private set(letters: Letters, isRtl: boolean): void {
    const { context } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.font = fontOf(letters);
    context.letterSpacing = `${letters.track ?? 0}px`;
    context.direction = isRtl ? "rtl" : "ltr";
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
  put(line: Words, { x, y, place, room, cut = 0 }: Spot, shapes: Shapes): void {
    if (line.words === "" || (line.ink & 255) === 0) {
      return;
    }
    const { fine } = this;
    const scale = this.scale * fine;
    // Letters can begin between two pixels. A browser rounds each of them by itself, so this has to
    // be exact. Layout counts in 64ths as well. Finer ones begin on a whole pixel of the screen all the same.
    const whole = Math.floor(x * this.scale + 0.001) * fine;
    const picture = this.pictureOf(line, Math.round((x * scale - whole) * 64) / 64);
    const { piece, left, up, isColor, isOnWhite } = picture;
    this.oldest = Math.min(this.oldest, picture.number);
    const skip =
      cut > 0 ? Math.min(piece.wide, Math.max(0, left + Math.round(cut * this.scale) * fine)) : 0;
    const end = (many: number): number => Math.round((x + many) * this.scale) * fine;
    const most = room === undefined ? piece.wide : left + end(room) - whole;
    const wide = Math.max(0, Math.min(piece.wide, most) - skip);
    if (wide <= 0) {
      return;
    }
    const rect = {
      x: (whole + skip - left) / scale,
      y: y + (this.baseOf(line.on ?? line.letters) * fine - up) / scale,
      wide: wide / scale,
      high: piece.high / scale,
    };
    const mask = isColor ? undefined : { ink: line.ink, isOnWhite };
    shapes.picture(rect, { ...piece, u: piece.u + skip, wide }, place, mask);
  }

  /** Puts lines below each other, the first one in this spot. */
  putLines(
    { words, lines, isRtl }: Lines,
    { letters, ink }: Pick<Words, "letters" | "ink">,
    { x, y, place, room }: Spot,
    shapes: Shapes,
  ): void {
    for (const [k, { from, to, cuts, x: left, hasEllipsis, joins }] of lines.entries()) {
      const own = cuts
        ? words.slice(from, to)
        : hasEllipsis
          ? inContext(words.slice(from, to), 0, to - from, isRtl)
          : inContext(words, from, to, isRtl);
      const join = joins ? "\u200d" : "";
      const mark = hasEllipsis && RIGHT_TO_LEFT.test(own) ? (isRtl ? "\u200f" : "\u200e") : "";
      const said = hasEllipsis ? `${own}${join}${mark}…` : own;
      const cut = room !== undefined && left < 0 ? -left : 0;
      const lineRoom = room === undefined ? undefined : Math.max(0, room - left);
      const spot = { x: x + left, y: y + k * letters.line, place, room: lineRoom, cut };
      this.put({ words: said, letters, ink, isRtl, cuts }, spot, shapes);
    }
  }
  /** Puts what stands behind the last word of such lines, to where one reads. */
  putSign(
    { sign, lines, isRtl }: Lines,
    { letters: around, ink }: Pick<Words, "letters" | "ink">,
    { x, y, place }: Spot,
    shapes: Shapes,
  ): void {
    const last = lines.at(-1);
    if (sign && last) {
      const letters = { ...around, size: sign.size };
      const by = isRtl ? -sign.far - this.wideOf(sign.says, letters) : last.wide + sign.far;
      const spot = { x: x + last.x + by, y: y + (lines.length - 1) * letters.line, place };
      this.put({ words: sign.says, letters, ink }, spot, shapes);
    }
  }
  /** Puts a picture on the list, on exactly the pixels that its box has. */
  show(shown: Shown, place: number, shapes: Shapes): void {
    const { scale } = this;
    const { src, loaded, rect, round, isWhole } = shown;
    const [x, y] = [this.across + rect.x * scale, this.down + rect.y * scale];
    const [w, h] = [rect.wide * scale, rect.high * scale];
    const [[left, wide], [top, high]] = [onPixels(x, w, HALF), onPixels(y, h, HALF)];
    if (wide < 1 || high < 1) {
      return;
    }
    const all = fitted({ wide: w, high: h }, loaded, isWhole);
    const [across, wideAll] = onPixels(x + all.x, all.wide, JUST);
    const [down, highAll] = onPixels(y + all.y, all.high, JUST);
    const goal = { x: across - left, y: down - top, wide: wideAll, high: highAll };
    const key = [wide, high, round, ...Object.values(goal), src].join("|");
    const { piece, number } = this.kept(key, () => this.paint(shown, { wide, high }, goal));
    this.oldest = Math.min(this.oldest, number);
    shapes.picture({ ...rect, wide: wide / scale, high: high / scale }, piece, place);
  }
  private paint({ loaded, round }: Shown, { wide, high }: Size, goal: Rect): Picture {
    const { context, scale, coarse } = this;
    const size = [Math.ceil(wide / coarse), Math.ceil(high / coarse)] as const;
    const { piece, number } = this.shelves.add(...size, "faces");
    context.save();
    context.setTransform(1, 0, 0, 1, piece.u, piece.v);
    context.clearRect(0, 0, piece.wide, piece.high);
    const by = 1 / coarse;
    const all = { x: goal.x * by, y: goal.y * by, wide: goal.wide * by, high: goal.high * by };
    paintInto(context, loaded, piece, round * scale * by, all);
    context.restore();
    this.hand(piece);
    return { ...ALONE, piece, number };
  }

  private pictureOf(line: Words, part: number): Picture {
    const { words, letters, ink, isRtl = false, cuts } = line;
    const isColor = COLOR.test(words);
    const isOnWhite = isDarkInk(ink);
    const kind = isColor ? `c:${ink}` : isOnWhite ? "w" : "b";
    const cutKey = cuts ? `|${cuts.map(([, at]) => Math.round(at * 64)).join(",")}` : "";
    const key = `${typeOf(letters)}|${kind}|${this.fine}|${part}|${isRtl}|${words}${cutKey}`;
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
    const { context, fine } = this;
    const scale = this.scale * fine;
    const onWhole = (size: number): number => Math.ceil(size / fine) * fine;
    this.mount();
    this.set(letters, isRtl);
    context.textAlign = "left";
    const size = context.measureText(this.said(words, letters));
    // Letters can be a pixel bigger than a browser says, and nothing of the next picture may shine in.
    const edge = Math.ceil(scale) + 1;
    const left = onWhole(Math.ceil(Math.max(0, size.actualBoundingBoxLeft) * scale) + edge);
    const up = onWhole(Math.ceil(size.actualBoundingBoxAscent * scale) + edge);
    const right = Math.max(size.actualBoundingBoxRight, size.width, this.endOf(cuts));
    const { piece, number } = this.shelves.add(
      onWhole(left + Math.ceil(right * scale) + edge + 1),
      onWhole(up + Math.ceil(size.actualBoundingBoxDescent * scale) + edge),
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
    for (const [says, x] of cuts ?? [[words, 0] as const]) {
      context.fillText(this.said(says, letters), x, 0);
    }
    context.restore();
    this.hand(piece);
    return { piece, left, up, number, isColor, isOnWhite };
  }
  /** How far a line reaches whose pieces stand where the page has them. With a tab in it, that's further than in a canvas. */
  private endOf([first, ...others]: readonly Cut[] = []): number {
    if (!first) {
      return 0;
    }
    const [says, x] = others.reduce((far, cut) => (cut[1] > far[1] ? cut : far), first);
    return x + this.context.measureText(says).width;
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
    const { fresh } = this;
    const at = fresh.findIndex(({ u, v, wide }) => v === piece.v && u + wide === piece.u);
    const before = fresh[at];
    if (before) {
      const high = Math.max(before.high, piece.high);
      fresh[at] = { ...before, wide: before.wide + piece.wide, high };
    } else {
      fresh.push(piece);
    }
  }

  /**
   * How far below the top of its line a font stands. Every browser rounds this its own way, so we ask.
   * Only on a page that is shown smaller than it is, none of them rounds.
   */
  baseOf(letters: Letters): number {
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

/**
 * On which pixels something begins that goes from here on, and how many it has. A browser rounds each side by itself,
 * wherever that is on the page. So all of a picture can begin a pixel further out than from the corner of its box.
 */
function onPixels(from: number, size: number, half: number): readonly [from: number, many: number] {
  const [start, end] = [Math.floor(from + half), Math.floor(from + size + half)];
  return [start, end - start];
}
/** Boxes are rounded as the painter does it. For what lies in one, a browser only cuts off less than a 64th before that. */
const [HALF, JUST] = [0.5 + TIE, 0.5 + 1 / 128];
/** What a picture has nothing to say about, because only letters need that. */
const ALONE = { left: 0, up: 0, isColor: true, isOnWhite: false };
/** No browser has more room than that in one canvas on every device. */
const [WIDE, HIGH] = [4096, 4096];
/** Enough for every line of a screen full of words, and some more. */
function storeHigh({ clientWidth, clientHeight }: HTMLElement, scale: number): number {
  const pixels = clientWidth * clientHeight * scale * scale;
  return Math.min(HIGH, Math.max(1024, Math.ceil((pixels * 1.25) / WIDE)));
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
