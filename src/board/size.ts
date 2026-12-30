// How big a box is and where it sits, in the words of the language: a number, the rest, or nothing at
// all where it fills its room anyway. There is no number for a place. So a box sits at one of the
// sides, in the middle, or behind the one before it.
import { isPicture, isSmall, type Sits, sitsAt, type Way } from "#bones/place";
import { type Box, type Facts, type Place, PLACES } from "#bones/tree";
import type { Kid } from "#board/lay";
import { end, other, type Rect, size, start } from "#board/rect";

/** The room for one more box: between two others, or behind the last one. */
export interface Slot {
  /** The room of the box around them all. */
  readonly inner: Rect;
  /** How they follow each other, and how far they stand apart. */
  readonly along: Way;
  readonly gap: number;
  readonly before?: Neighbor | undefined;
  readonly after?: Neighbor | undefined;
  /** One of the others takes the rest, so no room is free. */
  readonly isTaken: boolean;
  /** Together with the new one, they fill all the room. Only then there's a rest for one of them to take. */
  readonly isFull?: boolean;
  /** The box around them scrolls. Its room has no end, so nothing can take the rest of it. */
  readonly isEndless?: boolean;
  /** They stand in a row of a table. So each of them has a place in its column, and none in the room of the row. */
  readonly isLined?: boolean;
  /** So much of the room is only there because of what is in it, as on a page that is longer than its screen. */
  readonly over?: number;
  /** Across, the box around them is only as big as what is in it. So it grows with a bigger one. */
  readonly canGrow?: boolean;
}
type Neighbor = Pick<Kid, "rect" | "side">;

/** The word for this place, or nothing where a box fills both directions. */
export function placeFor(x: Sits, y: Sits): Place | undefined {
  // "middle" alone means both, so beside it the other direction has to say something as well.
  const isHalf = x === "middle" || y === "middle";
  const [left, top] = [x, y].map((sits) => (isHalf && sits === "fill" ? "start" : sits));
  return PLACES.find((place) => sitsAt(place, 0) === left && sitsAt(place, 1) === top);
}
/** The same, by the way in which the others follow each other. */
export const placeIn = (way: Way, along: Sits, across: Sits): Place | undefined =>
  way === 0 ? placeFor(along, across) : placeFor(across, along);

/**
 * What a box is among others that go this way. In a row, a small one stands in the middle without a word. So there
 * the top needs one, and to be as high as the row it needs its size.
 */
export const isSmallIn = (along: Way, { inside, ...box }: Box): boolean =>
  along === 0 && isSmall(box, inside !== undefined);
/** The word for a small one in a row. `down` is "fill" where nobody has asked for anything. */
export const placeOfSmall = (across: Sits, down: Sits): Place | undefined =>
  down === "start" || down === "end"
    ? placeFor(across, down)
    : across === "middle"
      ? "middle"
      : placeFor(across, "fill");

/** No hand makes a box smaller than this. */
export const LEAST = 8;
/** Nobody draws to the pixel. */
export const inSteps = (pixels: number): number => Math.max(LEAST, Math.round(pixels / 4) * 4);
/** A size in this direction. */
export const sizeIn = (way: Way, pixels: number): Facts =>
  way === 0 ? { wide: pixels } : { high: pixels };

/**
 * Where something stands among the others and across them. "fill" is where it stands without a word: behind
 * the one before it, or at the start.
 */
export interface Stand {
  readonly along: Sits;
  readonly across: Sits;
  /** It fills all the room across, so it needs no size there. */
  readonly isFull: boolean;
}
export function standsIn(rect: Rect, slot: Slot, slack: number, isSmallOne = false): Stand {
  const isFull = fillsAcross(rect, slot, slack);
  const sideOf = isSmallOne ? sideOfSmall : sideAcross;
  const across = isFull ? "fill" : sideOf(rect, slot, slack);
  return { along: sideAlong(rect, slot, slack), across, isFull };
}

/** Everything about a box that somebody has drawn there. `what` is what it is already. */
export function factsFor(drawn: Rect, slot: Slot, slack: number, what?: Box): Facts {
  const { inner, along } = slot;
  const way = other(along);
  const isFilled = isPicture(what?.kind) && fillsAcross(drawn, slot, slack);
  if (what && !isFilled && isSmallIn(along, { ...what, high: drawn.high })) {
    return factsForSmall(drawn, slot, slack);
  }
  const { isFull, across, along: next } = standsIn(drawn, slot, slack);
  const wide = isFull ? {} : sizeIn(way, inSteps(size(drawn, way)));
  // No word means the middle of one direction and all of the other one.
  if (across !== "middle" && takesRest(drawn, slot, slack)) {
    const at = placeIn(along, "fill", across);
    return { ...wide, rest: true, ...(at && { at }) };
  }
  const long = sizeIn(along, inSteps(size(drawn, along)));
  if (next === "middle" && isFull) {
    return { ...wholeAcross(inner, way), ...long, at: "middle" };
  }
  const at = placeIn(along, next, across);
  return { ...wide, ...long, ...(at && { at }) };
}
function factsForSmall(drawn: Rect, slot: Slot, slack: number): Facts {
  const { isFull, across, along: next } = standsIn(drawn, slot, slack, true);
  const high = isFull ? wholeAcross(slot.inner, 1) : sizeIn(1, inSteps(drawn.high));
  const isRest = takesRest(drawn, slot, slack);
  const at = placeOfSmall(isRest ? "fill" : next, across);
  const wide = isRest ? { rest: true as const } : sizeIn(0, inSteps(drawn.wide));
  return { ...wide, ...high, ...(at && { at }) };
}
/** Nobody leaves out a whole bar by mistake, and hardly any is lower than this. */
const BAR = 48;
function fillsAcross(drawn: Rect, { inner, along, canGrow }: Slot, slack: number): boolean {
  const way = other(along);
  const room = size(inner, way);
  const [before, after] = [
    start(drawn, way) - start(inner, way),
    end(inner, way) - end(drawn, way),
  ];
  const less = Math.min(Math.max(slack * 2.2, room * 0.12), room / 3);
  const isNear = Math.max(before, after) <= Math.min(slack * 4, BAR);
  return isNear && before + after <= less && !(canGrow && before + after < -slack);
}
/** Whether it takes all the room between its neighbors. */
function takesRest(drawn: Rect, slot: Slot, slack: number): boolean {
  const { along, before, after, isTaken, isEndless, isFull = true } = slot;
  const [first, last] = freeAround(drawn, slot);
  const near = nearIn(slot, slack);
  const isWhole = Math.abs(first) < near && Math.abs(last) < near;
  // What stands in the middle would have to go to one end.
  const isMoving = before?.side === "middle" || after?.side === "middle";
  const room = first + size(drawn, along) + last;
  return isFull && isWhole && room > 48 && !isTaken && !isEndless && !isMoving;
}

/**
 * What a box says about its place when somebody carries it there. It keeps its size, or it still fills the
 * room. `from` is how the boxes follow each other where it was.
 */
export function placedFor(rect: Rect, slot: Slot, slack: number, box: Box, from: Way): Facts {
  const { inner, along, before, after } = slot;
  // Among others that go the other way, it can't take the rest all at once.
  const isRest = box.rest === true && (from === along || !(before ?? after));
  const way = other(along);
  const isSized = (way === 0 ? box.wide : box.high) !== undefined;
  const next = isRest ? "fill" : sideOf(rect, slot, slack, box);
  if (isSmallIn(along, box)) {
    const at = placeOfSmall(next, sideOfSmall(rect, slot, slack));
    return { ...(isRest && { rest: true }), ...(at && { at }) };
  }
  const isFull = !isSized && sitsAt(box.at, way) === "fill";
  const beside = isFull ? "fill" : sideAcross(rect, slot, slack);
  if (next === "middle" && isFull) {
    return { ...wholeAcross(inner, way), at: "middle" };
  }
  const at = placeIn(along, next, beside);
  return { ...(isRest && { rest: true }), ...(at && { at }) };
}
/** Where it stands along the others from now on. In a row of a table, that's in its column, and nobody has moved it in there. */
const sideOf = (rect: Rect, slot: Slot, slack: number, { at }: Box): Sits =>
  slot.isLined ? sitsAt(at, slot.along) : sideAlong(rect, slot, slack);
/** "middle" means both directions. So what fills one of them needs its size there. */
export const wholeAcross = (inner: Rect, way: Way): Facts =>
  sizeIn(way, Math.max(LEAST, Math.floor(size(inner, way))));

// --- the sides

/** Across the way of the others, it's the side that is nearest. */
function sideAcross(rect: Rect, { inner, along }: Slot, slack: number): Sits {
  const way = other(along);
  const [before, after] = [start(rect, way) - start(inner, way), end(inner, way) - end(rect, way)];
  const middle = Math.abs(before - after) / 2;
  // At the start, no word is needed. So a hand may be off by a bit more there. And what is bigger than
  // the room has no side at all.
  if (before + after <= 0 || before - slack / 2 <= Math.min(middle, after)) {
    return "fill";
  }
  return middle <= after ? "middle" : "end";
}

/** A small one in a row needs no word for the middle. So a hand may be off by a good deal more there. */
function sideOfSmall(rect: Rect, { inner }: Slot, slack: number): Sits {
  const [before, after] = [start(rect, 1) - start(inner, 1), end(inner, 1) - end(rect, 1)];
  const middle = Math.abs(before - after) / 2;
  if (before + after <= 0 || middle <= Math.min(before, after) + slack * 1.5) {
    return "fill";
  }
  return before < after ? "start" : "end";
}

/** Before this part of the free room a box goes up to the others, and behind that one it sits at the end. */
const [MIDDLE, END] = [1 / 3, 3 / 4];
/**
 * Along that way, a box stays about where it is: at the end of the free room, in its middle, or behind
 * the one before it, which needs no word.
 */
function sideAlong(rect: Rect, slot: Slot, slack: number): Sits {
  const [first, last] = freeAround(rect, slot);
  const { before = { side: "start" }, after = { side: "end" } } = slot;
  if (!hasFree(rect, slot, slack) || before.side === after.side) {
    return "fill";
  }
  const part = first / (first + last);
  if (part < 0.7 && first < nearIn(slot, slack) * 1.6) {
    return "fill";
  }
  if (isNextLine(rect, slot) && first < LOOSE && last > slack * 0.6) {
    return "fill";
  }
  if (before.side === "start" && after.side === "end") {
    return part < MIDDLE ? "fill" : part < END ? "middle" : "end";
  }
  // One of the two stands in the middle already. It goes along with that one, or to the other one.
  return part < 0.5 ? "fill" : after.side;
}
/** So much room somebody leaves between two lines of text and still means the next line. */
const LOOSE = 48;
/** Whether both are low and long, and one comes below the other. */
function isNextLine(rect: Rect, { along, before }: Slot): boolean {
  const isLine = ({ wide, high }: Rect): boolean => high <= 48 && wide > high * 3;
  return along === 1 && before !== undefined && isLine(before.rect) && isLine(rect);
}
/** Whether there is any free room beside it. Without that, its place says nothing. */
export function hasFree(rect: Rect, slot: Slot, slack: number): boolean {
  const [first, last] = freeAround(rect, slot);
  return !slot.isTaken && first + last >= slack * 2;
}
/** Whether it sits at the end of the free room there. */
export const isAtEnd = (rect: Rect, slot: Slot, slack: number): boolean =>
  sideAlong(rect, slot, slack) === "end";
/** Whether there is enough free room for it. */
export function fitsIn(rect: Rect, slot: Slot): boolean {
  const [first, last] = freeAround(rect, slot);
  return !slot.isTaken && first + last >= 0;
}

/** How much room is free before it and behind it. Below zero it lies over a neighbor. */
export function freeAround(rect: Rect, slot: Slot): readonly [first: number, last: number] {
  const [from, to] = roomIn(slot);
  return [start(rect, slot.along) - from, to - end(rect, slot.along)];
}
/** From where to where one can go between its neighbors. */
export const roomIn = ({ inner, along, gap, before, after }: Slot): readonly [number, number] => [
  before ? end(before.rect, along) + gap : start(inner, along),
  after ? start(after.rect, along) - gap : end(inner, along),
];
/** How far beside a line still means that line. */
export const nearIn = ({ inner, along }: Pick<Slot, "inner" | "along">, slack: number): number =>
  Math.max(slack * 1.8, size(inner, along) * 0.05);
