// What the painter gets: flat shapes from back to front, and a table of places. No shape knows where
// it ends up. It points to a row of the table, so scrolling and zooming change one row there, and
// everything that stayed the same is copied as it is.
//
// Shapes count in pixels of the page. The table says how big those are on the screen, and only the
// painter rounds.
import type { Camera } from "#engine/places";
import type { Color } from "#skin/skin";

/**
 * Numbers for each shape: x, y, wide, high | u, v | place, kind and box | round, line | fill | edge | height, thick. In the
 * place of u and v, light has how deep in space both of its points are, in sixteenths of a pixel.
 * A kind has four bits, and the number of a box has twelve. Whatever else a shape says about itself goes elsewhere: that
 * its edge is dotted is the top bit of its line, and that it's only a label is the top bit of how thick it is.
 */
export const SHAPE = 10;
export const BOX = 0;
export const PICTURE = 1;
/** A box with a cross from corner to corner. */
export const CROSSED = 2;
/** A box that ends softly, as a shadow does. */
export const SOFT = 3;
/** A box full of dots. Only a board has those. */
export const DOTS = 4;
/** The tick inside a checked square, as thick as `line`. */
export const CHECK = 5;
/** It draws nothing. What the shape before it still has to say stands here. */
export const MORE = 6;
/** From here on, a shape is light or glass, and has a program of its own (src/engine/light-shader.ts). This goes from point to point. */
export const BEAM = 11;
/** It lies between two edges. One reaches from its first two points to those of the shape behind it. */
export const SHEET = 12;
/** A piece of a line, which knows the points before and after it. */
export const LINK = 13;
/** All that shines around something from point to point. */
export const GLOW = 14;
/** Corners and edges are kept in sixteenths of a pixel. */
export const PARTS = 16;
/**
 * No store of pictures has so many rows. So a piece from this one on stands beside the store: a page on its way to another look
 * still needs it, and others have its place.
 */
export const ASIDE = 4096;
/** With this bit in its line, the edge of a box has gaps. It's free, because no edge is 2,048 pixels thick. */
export const DOTTED = 0x8000;
/** With this bit in its thickness, a shape only stands on the edge of a box, as its name does. */
export const LABEL = 0x8000;

/** A rectangle with round corners. Sizes are CSS pixels on the web and points on iOS. */
export interface Shape {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  /** 0xRRGGBBAA */
  readonly color: Color;
}

/** Where something is, in pixels of the page. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
export interface Paint {
  /** Its row in the table of places. */
  readonly place: number;
  readonly fill: Color;
  readonly edge?: Color;
  /** How thick the edge is. It's inside of the shape. */
  readonly line?: number;
  readonly round?: number;
  readonly isCrossed?: boolean;
  readonly isCheck?: boolean;
  /** Its edge is a dotted line. */
  readonly isDotted?: boolean;
  /** It has no edge. Over so many pixels as `line` says, its color gets weaker until there is nothing left of it. */
  readonly isSoft?: boolean;
  /** It's a slab, and one sees its sides from the side. This is how thick it is, in whole pixels of the page. */
  readonly thick?: number;
}
/** Round dots in rows. One of them stands where their place begins. */
export interface Dotted {
  readonly place: number;
  readonly fill: Color;
  /** How large each of them is, and how far it is from there to the next one. */
  readonly size: number;
  readonly step: number;
  /** In the middle of the box they have all of their color, and none where it ends to the right. */
  readonly isLight?: boolean;
}
/** A piece of the painter's store of pictures, such as a line of words. It counts in the store's own pixels. */
export interface Piece {
  readonly u: number;
  readonly v: number;
  readonly wide: number;
  readonly high: number;
}
/** A picture that holds only where ink is, and gets its color from the painter. */
export interface Mask {
  readonly ink: Color;
  /** Drawn black on white, so `1 - red` says how much ink is there. */
  readonly isOnWhite?: boolean;
}

/** A point in pixels of the page. */
export type Point = readonly [x: number, y: number];
/** A point in space: how far to the right, how far up, and how far away from whoever looks. */
export type Spot = readonly [x: number, y: number, z: number];
/** A list of shapes that grows. Both views look at the same memory. */
export class Shapes {
  floats: Float32Array;
  words: Uint32Array;
  count = 0;
  /**
   * The number of the box that the next shapes belong to. It stands beside their kind, for whoever compares two
   * lists. The bones leave it at 0.
   */
  tag = 0;
  /** How often it has begun anew. As long as this and `count` are the same, all of it is. */
  turn = 0;
  /**
   * So high above the board stands whatever comes from here on, in whole pixels of the page. From the front, nobody
   * sees that.
   */
  height = 0;
  /** And it only stands on the edge of a box, as its name does. From some sides, those are in the way. */
  isLabel = false;
  /** All points of light in this list stand in space, and one sees them through this. */
  camera: Camera | undefined;
  constructor(room = 16) {
    const memory = new ArrayBuffer(room * SHAPE * 4);
    this.floats = new Float32Array(memory);
    this.words = new Uint32Array(memory);
  }
  clear(): void {
    [this.count, this.tag, this.height, this.isLabel] = [0, 0, 0, false];
    this.camera = undefined;
    this.turn++;
  }
  box({ x, y, wide, high }: Rect, paint: Paint): void {
    const { place, fill, edge = 0, line = 0, round = 0, thick = 0, isDotted } = paint;
    const at = this.next(x, y, wide, high, place, kindOf(paint), thick);
    const lineAndDots = Math.round(line * PARTS) | (isDotted ? DOTTED : 0);
    this.words[at + 6] = pair(Math.round(round * PARTS), lineAndDots);
    this.words[at + 7] = fill;
    this.words[at + 8] = edge;
  }
  picture({ x, y, wide, high }: Rect, { u, v, ...size }: Piece, place: number, mask?: Mask): void {
    const at = this.next(x, y, wide, high, place, PICTURE);
    this.words[at + 4] = pair(u, v);
    this.words[at + 6] = pair(size.wide, size.high);
    if (mask) {
      this.words[at + 7] = mask.ink;
      this.words[at + 8] = mask.isOnWhite ? 255 : 128;
    }
  }
  /** Copies shapes that didn't change. Their places are counted from `place` on. */
  copy(from: Shapes, start: number, end: number, place: number): void {
    this.grow(end - start);
    const { words } = this;
    let to = this.count * SHAPE;
    words.set(from.words.subarray(start * SHAPE, end * SHAPE), to);
    for (let shape = start; shape < end; shape++) {
      words[to + 5] = (words[to + 5] ?? 0) + place;
      to += SHAPE;
    }
    this.count += end - start;
  }
  /** Room for one more shape. Says where its numbers begin. */
  next(
    x: number,
    y: number,
    wide: number,
    high: number,
    place: number,
    kind: number,
    thick = 0,
  ): number {
    this.grow(1);
    const at = this.count * SHAPE;
    this.count++;
    const { floats, words } = this;
    floats[at] = x;
    floats[at + 1] = y;
    floats[at + 2] = wide;
    floats[at + 3] = high;
    // One by one, that's quicker than to fill so few of them.
    [words[at + 4], words[at + 6], words[at + 7], words[at + 8]] = [0, 0, 0, 0];
    words[at + 5] = pair(place, kind + this.tag * 16);
    words[at + 9] = pair(this.height, thick | (this.isLabel ? LABEL : 0));
    return at;
  }
  private grow(more: number): void {
    const wanted = (this.count + more) * SHAPE;
    if (wanted <= this.words.length) {
      return;
    }
    const before = this.words;
    const memory = new ArrayBuffer(Math.max(wanted, before.length * 2) * 4);
    this.floats = new Float32Array(memory);
    this.words = new Uint32Array(memory);
    this.words.set(before);
  }
}
/**
 * Where the shapes end that one program draws in one go, from this one on, and whether that's light. What belongs to the
 * shape before it goes along with that.
 */
export function runAt(
  { words, count }: Shapes,
  from: number,
): readonly [to: number, isLight: boolean] {
  const kindAt = (shape: number): number => ((words[shape * SHAPE + 5] ?? 0) >>> 16) & 15;
  const isLight = kindAt(from) >= BEAM;
  let to = from + 1;
  for (; to < count; to++) {
    const kind = kindAt(to);
    if (kind !== MORE && kind >= BEAM !== isLight) {
      break;
    }
  }
  return [to, isLight];
}
const kindOf = ({ isCrossed, isCheck, isSoft }: Paint): number =>
  isSoft ? SOFT : isCheck ? CHECK : isCrossed ? CROSSED : BOX;
/** Two whole numbers below 65,536 in one. */
export const pair = (low: number, high: number): number => ((low & 0xffff) | (high << 16)) >>> 0;
/** All dots that stand in this box, as one shape. Only a board has those, so no other page loads this. */
export function putDots(
  shapes: Shapes,
  { x, y, wide, high }: Rect,
  { place, fill, size, step, isLight }: Dotted,
): void {
  const at = shapes.next(x, y, wide, high, place, DOTS);
  // A small mistake would add up from dot to dot. So both are kept as they are.
  [shapes.floats[at + 4], shapes.floats[at + 6]] = [step, size];
  [shapes.words[at + 7], shapes.words[at + 8]] = [fill, isLight ? 1 : 0];
}
