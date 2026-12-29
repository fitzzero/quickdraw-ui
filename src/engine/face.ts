// A picture that code gives to a box, such as somebody's face. The player brings the picture itself. This says what
// one sees until then, and where in its box the picture goes, so that all players do the same.
import { isObject, type Part } from "#engine/given";
import { type Cell, isFace } from "#engine/page";
import type { Rect } from "#engine/shape";
import { sketchOf } from "#engine/sketch";
import type { Letters } from "#skin/skin";

/** What code gave to a picture, with nothing left open. */
export interface Face {
  /** Its address, if it has one. */
  readonly src: string | undefined;
  readonly says: string;
  /** Until it has come, one sees the first letter of this. */
  readonly letter: string;
  /** One sees all of it. Without that, it fills its box, and what sticks out is cut off. */
  readonly isWhole: boolean;
  /** The drawing says that its box is too large for one. So it has no address here. */
  readonly isLarge: boolean;
}
/**
 * Nothing comes back for a picture that code says nothing about. That one stays a cross. One that code draws by itself has no
 * address and no letter.
 */
export function faceOf({ given, words }: Part, cell: Cell): Face | undefined {
  const own = given[cell.at];
  if (!isFace(cell) || !isObject(own)) {
    return undefined;
  }
  const { src, letter, fit } = own;
  if (![src, letter, own["says"]].some((one) => typeof one === "string")) {
    return undefined;
  }
  const says = words[cell.at] ?? "";
  const address = typeof src === "string" && src !== "" ? src : undefined;
  const isLarge = address !== undefined && isTooLarge(...cell.size);
  const first = typeof letter === "string" ? letter : says;
  return {
    src: isLarge ? undefined : address,
    ...{ says, letter: sketchOf({ given } as Part, cell) ? "" : first },
    ...{ isWhole: fit === "whole", isLarge },
  };
}

/** In pixels of the page. What is larger in one direction would fill the store with a few pictures, so it's a letter. */
const LARGEST = 256;
export const isTooLarge = (wide: number, high: number): boolean =>
  Math.max(wide, high) > LARGEST + 0.01;

/** A letter with its accents, a number, or a little picture such as 🧦. */
const FIRST =
  /\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier}|\u200d\p{Extended_Pictographic})*|[\p{L}\p{N}]\p{M}*/u;
/** What stands in the box until the picture has come. */
export const letterIn = (says: string): string => FIRST.exec(says)?.[0] ?? "";
/** How that letter looks. It follows from the size of the box, as far as the drawing or the look says one. */
export function letteringOf({ size, look }: Cell): Letters {
  const { words, wide, high } = look;
  const said = size.filter((one) => one >= 0);
  const sides = (said.length > 0 ? said : [wide, high]).filter((one) => one > 0);
  const own = sides.length === 0 ? words.size : Math.round(Math.min(...sides, LARGEST) * PART);
  const line = Math.round(own * 1.25);
  // With whole pixels above and below it, no browser has to round.
  const around = size[1] < 0 ? high : size[1];
  return { ...words, size: own, line: line + (Math.abs(around - line) % 2), track: 0, caps: true };
}
/** So much of the box is its letter. */
const PART = 0.42;

type Size = Pick<Rect, "wide" | "high">;
/** Where a picture goes, from the corner of its box: as large as fits, or as large as it takes to fill it. */
export function fitted(box: Size, picture: Size, isWhole: boolean): Rect {
  const sides = [box.wide / picture.wide, box.high / picture.high];
  const by = isWhole ? Math.min(...sides) : Math.max(...sides);
  const [wide, high] = [picture.wide * by, picture.high * by];
  return { x: (box.wide - wide) / 2, y: (box.high - high) / 2, wide, high };
}
