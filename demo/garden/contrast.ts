// How easy the words of the page are to read right now, and how well one sees its switches. It takes a picture without
// words, looks at every pixel behind each of them, and the worst one counts. So shadows, light and everything see-through
// are in there as well.
import { RADIO, SWITCH, TICK } from "#skin/skin";
import { SLIDE } from "#skin/slider";
import { AT } from "#twin/slider";
import type { FieldElement } from "#web/focus";

/** A part of a line of words. */
interface Around {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
/** The words of a box that somebody can see: the class of its element, their color, and where they are. */
export interface Words {
  readonly id: string;
  readonly ink: readonly number[];
  readonly at: readonly Around[];
}
/** The least contrast of all words in a box, and between which colors. */
export interface Contrast {
  readonly id: string;
  readonly by: number;
  readonly ink: string;
  readonly behind: string;
}

/**
 * From here on, all boxes look as if somebody did this with their hand, such as ":hover". No words can be seen anymore,
 * and what comes back says where they were. `showWords` ends it.
 */
export function hideWords(root: HTMLElement, asks: readonly string[]): readonly Words[] {
  const sheets = document.querySelectorAll<HTMLStyleElement>("style[data-colors]");
  for (const sheet of asks.length > 0 ? sheets : []) {
    let rules = sheet.textContent ?? "";
    // Only for boxes in which nothing else is held down: that one goes first, because it asks for the others, too.
    for (const ask of [...asks].reverse()) {
      rules = rules.replaceAll(ask, ask.startsWith(":not") ? "" : ":not(x)");
    }
    // One of them is only for the dark.
    sheet.after(newSheet(rules, sheet.media));
  }
  const all = [...textsIn(root), ...fieldsIn(root), ...lettersIn(root)];
  const words = all.flatMap(({ element, color, lines }) => {
    const at = lines.flatMap((line) => seenOf(element, line));
    const id = element.closest("[class^=b]")?.className ?? "";
    return at.length > 0 ? [{ id, ink: colorOf(color), at }] : [];
  });
  document.head.append(newSheet(HIDDEN));
  return words;
}
export function showWords(): void {
  for (const sheet of document.querySelectorAll("style[data-check]")) {
    sheet.remove();
  }
}
const CLEAR = "transparent!important";
const HIDDEN =
  `#app *,#app ::before,#app ::placeholder{color:${CLEAR};-webkit-text-fill-color:${CLEAR};text-shadow:none!important;caret-color:${CLEAR}}` +
  `#app :focus-visible,#app label:has(>.e:focus-visible){outline-color:${CLEAR}}`;
function newSheet(rules: string, media = ""): HTMLStyleElement {
  const sheet = document.createElement("style");
  sheet.media = media;
  sheet.dataset["check"] = "";
  sheet.textContent = rules;
  return sheet;
}

interface Text {
  readonly element: Element;
  readonly color: string;
  readonly lines: readonly Around[];
}
function* textsIn(root: HTMLElement): Generator<Text> {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (element?.checkVisibility()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const { color } = getComputedStyle(element);
      yield { element, color, lines: [...range.getClientRects()] };
    }
  }
}
/** What stands in a field, or its hint. Nobody tells where that is exactly. */
function* fieldsIn(root: HTMLElement): Generator<Text> {
  for (const field of root.querySelectorAll<FieldElement>(
    "input:not([type=radio],[type=checkbox],[type=range]),textarea",
  )) {
    if (field.checkVisibility()) {
      const { left, top, right, height } = field.getBoundingClientRect();
      const { paddingLeft, paddingTop, lineHeight } = getComputedStyle(field);
      const { color } = getComputedStyle(field, field.value === "" ? "::placeholder" : undefined);
      // One for many lines begins at the top.
      const isLong = field instanceof HTMLTextAreaElement;
      const [pad = 0, above = 0, high = 0] = [paddingLeft, paddingTop, lineHeight].map((size) =>
        Number.parseFloat(size),
      );
      const middle = top + (isLong ? above + high / 2 : height / 2);
      const line = { left: left + pad, right: right - pad, top: middle - 8, bottom: middle + 8 };
      yield { element: field, color, lines: [line] };
    }
  }
}

/** Where one sees a letter, because there's no picture on it. */
const LETTERS = "[data-letter]:not([data-picture=there],[data-picture=shown])";
/** The letter of somebody who has no picture. No element holds it, but it stands in the middle of its box. */
function* lettersIn(root: HTMLElement): Generator<Text> {
  for (const element of root.querySelectorAll(LETTERS)) {
    if (element.checkVisibility()) {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      const { color, fontSize } = getComputedStyle(element, "::before");
      const half = Number.parseFloat(fontSize) / 2;
      const [x, y] = [(left + right) / 2, (top + bottom) / 2];
      const line = { left: x - half, right: x + half, top: y - half, bottom: y + half };
      yield { element, color, lines: [line] };
    }
  }
}

/** So wide are the parts of a line of which one doesn't see everything. */
const PART = 8;
/** The parts of a line that one sees. It can be scrolled away, or something else lies on top of it. */
function seenOf(element: Element, line: Around): readonly Around[] {
  let { left, top, right, bottom } = line;
  for (
    let view = element.closest(".v,.w");
    view;
    view = view.parentElement?.closest(".v,.w") ?? null
  ) {
    const around = view.getBoundingClientRect();
    // The edge of what scrolls lies over the words in it.
    [left, top] = [Math.max(left, around.left + 2), Math.max(top, around.top + 2)];
    [right, bottom] = [Math.min(right, around.right - 2), Math.min(bottom, around.bottom - 2)];
  }
  [right, bottom] = [Math.min(right, innerWidth), Math.min(bottom, innerHeight)];
  const isOnTop = (x: number, y: number): boolean => {
    const there = document.elementFromPoint(x, y);
    return there !== null && (element.contains(there) || there.contains(element));
  };
  const heights = [top + 1, (top + bottom) / 2, bottom - 1];
  const isSeen = (from: number, to: number): boolean =>
    heights.every((y) => isOnTop(from, y) && isOnTop(to - 1, y));
  if (bottom - top < PART / 2 || right - left < PART) {
    return [];
  }
  if (isSeen(left, right) && isSeen((left + right) / 2, right)) {
    return [{ left, top, right, bottom }];
  }
  return Array.from({ length: Math.floor((right - left) / PART) }, (_, k) => left + k * PART)
    .filter((from) => isSeen(from, from + PART))
    .map((from) => ({ left: from, top, right: from + PART, bottom }));
}

/** All pixels of a picture, each with its red in the last byte. `scale` is how many there are for one of the page. */
interface Photo {
  readonly pixels: Uint32Array;
  readonly width: number;
  readonly scale: number;
}
/** Reads a picture that has come in letters. */
async function photoOf(picture: string): Promise<Photo> {
  const bytes = Uint8Array.from(atob(picture), (letter) => letter.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const { data, width } = penFor(image.width, image.height, image).getImageData(
    ...[0, 0, image.width, image.height],
  );
  return { pixels: new Uint32Array(data.buffer), width, scale: image.width / innerWidth };
}
/** Finds out about each of these words from a picture without them, in letters. */
export async function contrastsIn(
  picture: string,
  words: readonly Words[],
): Promise<readonly Contrast[]> {
  const { pixels, width, scale } = await photoOf(picture);
  return words.map(({ id, ink, at }) => {
    const colors = new Set<number>();
    for (const { left, top, right, bottom } of at) {
      for (let y = Math.ceil(top * scale); y < Math.floor(bottom * scale); y++) {
        const [from, to] = [Math.ceil(left * scale), Math.floor(right * scale)];
        for (const pixel of pixels.subarray(y * width + from, y * width + to)) {
          colors.add(pixel);
        }
      }
    }
    const all = [...colors].map((color) => contrastOf(ink, color));
    const start = { by: 21, ink: "", behind: "" };
    return { id, ...all.reduce((worst, one) => (one.by < worst.by ? one : worst), start) };
  });
}
/** So far above a switch, one sees what it lies on. */
const ABOVE = 3;
type Seen = Omit<Contrast, "id">;
const bestOf = (all: readonly Seen[]): Seen =>
  all.reduce((most, next) => (next.by > most.by ? next : most));
const worse = (one: Seen, other: Seen): Seen => (one.by < other.by ? one : other);
/** How well one sees the knob of each slider on the page, and its line or the edge of that. `at` says which color is there. */
function slidersIn(root: HTMLElement, at: (x: number, y: number) => number): readonly Contrast[] {
  return [...root.querySelectorAll<HTMLElement>("[type=range]:enabled+.t")]
    .filter((line) => line.checkVisibility())
    .map((line) => {
      const { left, right, top, height } = line.getBoundingClientRect();
      const [middle, half, share] = [top + height / 2, height / 2, line.style.getPropertyValue(AT)];
      const knob = left + SLIDE.knob / 2 + (right - left - SLIDE.knob) * Number(share);
      // The knob is never at both ends. And when something is wrong, the edge goes around the line.
      const empty = Number(share) > 0.5 && share !== "" ? left + height : right - height;
      const page = at(empty, middle - SLIDE.knob / 2);
      const across = Array.from({ length: half + ABOVE }, (_, k) => at(empty, middle - k));
      const onPage = bestOf(across.map((color) => contrastOf(inkOf(color), page)));
      const own = share === "" ? onPage : contrastOf(inkOf(at(knob, middle)), page);
      return { id: line.parentElement?.className ?? "", ...worse(own, onPage) };
    });
}
/**
 * How well one sees the switches that somebody can turn, from the same picture: the knob of each on its track, and the track
 * or its edge on the page. Without both, nobody knows whether it's on. So the one that is worse counts. And the same for sliders.
 */
export async function switchesIn(root: HTMLElement, picture: string): Promise<readonly Contrast[]> {
  const { pixels, width, scale } = await photoOf(picture);
  const at = (x: number, y: number): number =>
    pixels[Math.floor(y * scale) * width + Math.floor(x * scale)] ?? 0;
  const all = [...root.querySelectorAll("[role=switch]:enabled")];
  const toggles = all
    .filter((one) => one.checkVisibility())
    .map((one) => {
      const { left, top, height } = one.getBoundingClientRect();
      const [middle, half] = [top + height / 2, SWITCH.high / 2];
      const sides = [left + half, left + SWITCH.wide - half];
      const [empty = 0, knob = 0] = one.ariaChecked === "true" ? sides : [...sides].reverse();
      const page = at(empty, middle - half - ABOVE);
      const track = Array.from({ length: half }, (_, k) => at(empty, middle - half + k));
      const onPage = track.map((color) => contrastOf(inkOf(color), page));
      const best = onPage.reduce((most, next) => (next.by > most.by ? next : most));
      const onTrack = contrastOf(inkOf(at(knob, middle)), at(empty, middle));
      return { id: one.className, ...(onTrack.by < best.by ? onTrack : best) };
    });
  const signs = [...root.querySelectorAll<HTMLLabelElement>("label:has(>.e:enabled)")]
    .filter((one) => one.checkVisibility() && getComputedStyle(one, "::before").content !== "none")
    .map((one) => {
      const input = one.querySelector<HTMLInputElement>(":scope>.e");
      const { left, top, height } = one.getBoundingClientRect();
      const padX = Number.parseFloat(getComputedStyle(one, "::before").left) || 0;
      const size = input?.type === "radio" ? RADIO.size : TICK.size;
      const [cx, middle, half] = [left + padX + size / 2, top + height / 2, size / 2];
      const page = at(cx, middle - half - ABOVE);
      const ring = Array.from({ length: 7 }, (_, k) => at(cx, middle - half + k));
      const best = ring
        .map((color) => contrastOf(inkOf(color), page))
        .reduce((most, next) => (next.by > most.by ? next : most));
      if (!input?.checked) {
        return { id: one.className, ...best };
      }
      const mark =
        input.type === "radio"
          ? at(cx, middle)
          : at(left + padX + size * 0.6, middle - half + size * 0.515);
      const onSign = contrastOf(inkOf(mark), at(cx, middle - 5.5));
      return { id: one.className, ...(onSign.by < best.by ? onSign : best) };
    });
  return [...toggles, ...signs, ...slidersIn(root, at)];
}
const inkOf = (pixel: number): readonly number[] => [
  ...[pixel & 255, (pixel >> 8) & 255, (pixel >> 16) & 255, 255],
];
/** `behind` is a pixel, with its red in the last byte. */
function contrastOf(ink: readonly number[], behind: number): Omit<Contrast, "id"> {
  const below = [behind & 255, (behind >> 8) & 255, (behind >> 16) & 255];
  const seen = (ink[3] ?? 0) / 255;
  const own = below.map((part, k) => Math.round(part * (1 - seen) + (ink[k] ?? 0) * seen));
  const [a, b] = [lightOf(own), lightOf(below)];
  const by = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return { by: Math.floor(by * 100) / 100, ink: hexOf(own), behind: hexOf(below) };
}
/** How bright each part of a color is, by its number. That and the next one are from WCAG. */
const BRIGHT = Array.from({ length: 256 }, (_, part) =>
  part <= 10 ? part / 3294.6 : ((part / 255 + 0.055) / 1.055) ** 2.4,
);
const lightOf = ([red = 0, green = 0, blue = 0]: readonly number[]): number =>
  0.2126 * (BRIGHT[red] ?? 0) + 0.7152 * (BRIGHT[green] ?? 0) + 0.0722 * (BRIGHT[blue] ?? 0);
const hexOf = (color: readonly number[]): string =>
  `#${color.map((part) => part.toString(16).padStart(2, "0")).join("")}`;

function penFor(
  wide: number,
  high: number,
  image?: ImageBitmap,
): OffscreenCanvasRenderingContext2D {
  const options = { willReadFrequently: true };
  const canvas = new OffscreenCanvas(wide, high);
  const pen = canvas.getContext("2d", options) as OffscreenCanvasRenderingContext2D;
  if (image) {
    pen.drawImage(image, 0, 0);
  }
  return pen;
}
const pixel = penFor(1, 1);
/** Red, green, blue, and how much of it one sees. Whatever CSS calls it, a canvas knows. */
function colorOf(color: string): readonly number[] {
  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = color;
  pixel.fillRect(0, 0, 1, 1);
  return [...pixel.getImageData(0, 0, 1, 1).data];
}
