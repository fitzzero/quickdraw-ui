// One page that somebody else has open at this board, or an agent: where they point, what they have selected and
// what they are pulling. Their names are HTML and lie over the board, and the rest is painted with it.
import { whyDrawnIn, whyHeld } from "#board/held";
import type { Point, Rect } from "#board/rect";
import type { Follow } from "#board/strokes";
import type { Hand, Who } from "#board/wire";
import type { Color } from "#skin/skin";
import { css } from "#twin/color";
import { nameAgain } from "#web/board/mark-picked";
import type { PenFor } from "#web/board/over";
import type { Surface } from "#web/board/surface";
import { cornerSeen, pointSeen, seenRect } from "#web/board/where-seen";

/** After so long without a word, nobody knows any more where somebody points. In milliseconds. */
export const QUIET = 30_000;
/** Whoever has a box in hand says so again and again. After so long without that, they don't have it any more. */
const HOLDS = 4000;
/** It points up and to the left, as the mouse does. */
const ARROW = '<svg viewBox="0 0 16 18"><path d="M1 1l5 15 2.6-6.4L15 7z"/></svg>';
export const STAR =
  '<svg viewBox="0 0 12 12"><path d="M6 0l1.5 4.5L12 6 7.5 7.5 6 12 4.5 7.5 0 6l4.5-1.5z"/></svg>';

export class Other {
  readonly by: Who;
  private readonly surface: Surface;
  private hand: Hand = {};
  /** When it has last said something. */
  private when = 0;
  /** Where one sees that right now, on its way there. */
  private at: Hand["at"];
  /** Where an agent draws right now. It says nothing about that itself. */
  private pen: Point | undefined;
  private draft: Hand["draft"];
  private readonly pointer = document.createElement("div");
  /** Their name at what they have selected, while they have no pointer, or type. */
  private readonly tag: HTMLElement;

  constructor(by: Who, surface: Surface, layer: HTMLElement) {
    [this.by, this.surface, this.tag] = [by, surface, newPill(by)];
    const { pointer, tag } = this;
    pointer.className = "pointer";
    pointer.innerHTML = ARROW;
    pointer.append(newPill(by));
    tag.classList.add("tag");
    layer.append(pointer, tag);
  }
  hear(hand: Hand): void {
    [this.hand, this.when] = [hand, performance.now()];
  }
  /** One watches how it draws, and this is where. Without a point, that's over. */
  draw(at: Point | undefined): void {
    this.pen = at;
  }
  /** Somebody has given a box another name, or moved it. */
  follow(to: Follow): void {
    const { box, on } = this.hand;
    this.hand = {
      ...this.hand,
      ...(box !== undefined && { box: to(box) }),
      // "" is the board itself, and that has no name.
      ...(on && { on: to(on) }),
    };
  }
  /** Why one can't change this box right now. */
  whyHeld(path: string): string | undefined {
    const { by, hand, surface } = this;
    return performance.now() - this.when > HOLDS
      ? undefined
      : (whyHeld(by, hand, path) ?? whyDrawnIn(by, hand, seenRect(surface, path)));
  }
  /** Goes this share of the way that is left. Says whether it's still on its way. */
  step(share: number): boolean {
    const { hand, surface } = this;
    const { zoom } = surface.view;
    const at = this.pen ?? hand.at;
    this.at = at && nearer(this.at, at, share, zoom);
    this.draft = hand.draft && nearer(this.draft, hand.draft, share, zoom);
    return this.at !== at || this.draft !== hand.draft;
  }
  private get shownBox(): string | undefined {
    const { box } = this.hand;
    return box === undefined ? undefined : this.surface.seenPath(box);
  }
  private get rect(): ReturnType<typeof seenRect> {
    const { shownBox } = this;
    return shownBox === undefined ? undefined : seenRect(this.surface, shownBox);
  }
  /** Where one sees that they point. When one watches an agent draw, its hand says nothing about that. */
  private get point(): Point | undefined {
    const { at, hand, pen, surface } = this;
    return at && pointSeen(surface, at, pen ? undefined : hand.on);
  }
  /** Where one sees the corner of what they have selected. */
  private get corner(): Point | undefined {
    const { shownBox } = this;
    return shownBox === undefined ? undefined : cornerSeen(this.surface, shownBox);
  }
  /** Brings the names to where they belong in the window, stepping aside when another name already stands there. */
  place(color: Color, tags: Rect[] = []): void {
    const { by, hand, at, tag } = this;
    // An agent that waits points at nothing.
    const isResting = by.isAgent && (hand.does === "waits" || hand.does === "thinks");
    const isFresh = !isResting && performance.now() - this.when < QUIET;
    const isPointing = this.pen !== undefined || isFresh;
    const isTyping = hand.does === "types";
    const isNamed = isTyping || !at || !isPointing;
    const says = isTyping ? `${by.name} is typing` : by.name;
    const words = tag.lastElementChild;
    if (words && words.textContent !== says) {
      words.textContent = says;
    }
    put(this.pointer, isPointing ? this.point : undefined, color);
    const corner = isNamed ? this.corner : undefined;
    put(tag, corner && freeTag(tag, corner, tags), color);
  }
  /** Paints what they have selected, and what they are pulling. */
  mark(penFor: PenFor, color: Color): void {
    const { rect, draft, hand, shownBox, surface } = this;
    if (rect && shownBox !== undefined) {
      const over = penFor(shownBox);
      // Around one's own ring, in case both have selected the same box.
      over.box(rect, { edge: color, line: 2, out: 6, round: 8 * over.view.zoom + 6 });
      nameAgain(penFor, surface, shownBox);
    }
    const [x = 0, y = 0, wide = 0, high = 0] = draft ?? [];
    // Whoever draws a new box in a page has none yet.
    const page = draft && surface.sheetAt([x + wide / 2, y + high / 2])?.name;
    const over = penFor(shownBox ?? page);
    if (draft) {
      const look = { edge: color, fill: (color & 0xffffff00) | 0x1a, line: 1.5, round: 6 };
      over.box({ x, y, wide, high }, look);
    }
    over.spans(hand.lines ?? [], color);
  }
  remove(): void {
    this.pointer.remove();
    this.tag.remove();
  }
}
/** A name on a patch of its color. That of an agent has a small star. */
function newPill({ name, isAgent }: Who): HTMLElement {
  const [pill, words] = [document.createElement("div"), document.createElement("span")];
  pill.className = "pill";
  pill.innerHTML = isAgent ? STAR : "";
  words.textContent = name;
  pill.append(words);
  return pill;
}
/** Some of the way there, or all of it when nobody would see the rest. */
export function nearer<T extends readonly number[]>(
  now: T | undefined,
  goal: T,
  share: number,
  zoom: number,
): T {
  const next = now && goal.map((to, k) => (now[k] ?? to) + (to - (now[k] ?? to)) * share);
  const isThere = !next || next.every((one, k) => Math.abs((goal[k] ?? 0) - one) * zoom < 0.5);
  return isThere ? goal : (next as unknown as T);
}
function freeTag(tag: HTMLElement, [rawX, rawY]: Point, tags: Rect[]): Point {
  tag.hidden = false;
  const [wide, high] = [tag.offsetWidth || 80, tag.offsetHeight || 18];
  const y = Math.round(rawY);
  let x = Math.round(rawX);
  for (;;) {
    const hit = hitTag(tags, x, y, wide, high);
    if (!hit) {
      tags.push({ x: x - wide, y: y - 5 - high, wide, high });
      return [x, y];
    }
    x = hit.x - 6;
  }
}
function hitTag(
  tags: readonly Rect[],
  x: number,
  y: number,
  wide: number,
  high: number,
): Rect | undefined {
  for (const one of tags) {
    if (
      x - wide < one.x + one.wide + 6 &&
      x > one.x - 6 &&
      y - 5 - high < one.y + one.high + 2 &&
      y - 5 > one.y - 2
    ) {
      return one;
    }
  }
  return undefined;
}
function put(element: HTMLElement, at: Point | undefined, color: Color): void {
  element.hidden = at === undefined;
  if (at) {
    element.style.setProperty("--own", css(color));
    element.style.translate = `${Math.round(at[0])}px ${Math.round(at[1])}px`;
  }
}
