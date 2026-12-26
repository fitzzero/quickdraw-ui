// Everybody else at this board: where they point, what they have selected and what they are pulling, each in a
// color of their own. Their pointers are HTML and lie over the board, and the rest is painted with it.
import type { Follow } from "#board/strokes";
import type { Point } from "#board/rect";
import { onPane } from "#board/view";
import type { Hand, Who, Wire } from "#board/wire";
import type { Color } from "#skin/skin";
import { css } from "#twin/css";
import { seenRect } from "#web/board/aim";
import { faded } from "#web/board/ink";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

/** In so many milliseconds, a pointer does two thirds of its way. They come 20 times a second. */
const PACE = 60;
/** After so long without a word, nobody knows any more where somebody points. */
const QUIET = 30_000;
type Draft = NonNullable<Hand["draft"]>;

/** One page that somebody has open, or an agent. */
interface Other {
  readonly by: Who;
  hand: Hand;
  /** When it has last said something. */
  when: number;
  /** Where one sees that right now, on its way there. */
  at: Point | undefined;
  draft: Draft | undefined;
  readonly pointer: HTMLElement;
  /** Their name at what they have selected, while they have no pointer, or type. */
  readonly tag: HTMLElement;
}

export class Others {
  readonly element = document.createElement("div");
  private readonly surface: Surface;
  /** Somebody has come. They haven't heard anything of this page yet. */
  private readonly onNew: () => void;
  private readonly all = new Map<string, Other>();
  private readonly leave: () => void;
  /** Whoever was here keeps their color, by `Who.id`. */
  private readonly shades = new Map<string, number>();
  private colors: readonly Color[] = [0];
  private timer = 0;

  constructor(wire: Wire, surface: Surface, onNew: () => void) {
    [this.surface, this.onNew] = [surface, onNew];
    this.element.className = "others";
    this.element.setAttribute("aria-hidden", "true");
    this.leave = wire.hands(({ by, page, ...hand }) => {
      if (page !== wire.page) {
        this.hear(by, page, hand);
      }
    });
  }
  private hear(by: Who, page: string, hand: Hand): void {
    const { all, surface } = this;
    const known = all.get(page);
    if (Object.keys(hand).length === 0) {
      known?.pointer.remove();
      known?.tag.remove();
      all.delete(page);
    } else {
      const one = known ?? this.newOther(by, hand);
      all.set(page, one);
      [one.hand, one.when] = [hand, performance.now()];
      if (!known) {
        this.onNew();
      }
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => surface.ears.wake(), QUIET + 100);
    }
    surface.ears.wake();
  }
  private newOther(by: Who, hand: Hand): Other {
    const [pointer, tag] = [document.createElement("div"), document.createElement("div")];
    const name = document.createElement("span");
    name.textContent = by.name;
    pointer.innerHTML = POINTER;
    pointer.append(name);
    for (const one of [pointer, tag]) {
      one.classList.toggle("agent", by.isAgent === true);
    }
    pointer.className += " pointer";
    tag.className += " tag";
    this.element.append(pointer, tag);
    return { by, hand, when: 0, at: hand.at, draft: hand.draft, pointer, tag };
  }

  // --- colors

  /** It comes from who they are, unless somebody else here has the same one already. */
  private colorOf({ id }: Who): Color {
    const { shades, colors } = this;
    let shade = shades.get(id);
    if (shade === undefined) {
      const taken = new Set(shades.values());
      const first = [...id].reduce((sum, one) => (sum * 31 + one.charCodeAt(0)) % 9973, 7);
      const free = colors.findIndex((_, k) => !taken.has((first + k) % colors.length));
      shade = (first + Math.max(0, free)) % colors.length;
      shades.set(id, shade);
    }
    return colors[shade] ?? 0;
  }
  /** The light is another one now. */
  paint(colors: readonly Color[]): void {
    this.colors = colors;
  }

  // --- each picture

  /** Somebody has given a box another name, or moved it. */
  follow(to: Follow): void {
    for (const one of this.all.values()) {
      const { box } = one.hand;
      if (box !== undefined) {
        one.hand = { ...one.hand, box: to(box) };
      }
    }
  }
  /** One moment later. Says whether somebody's pointer is still on its way. */
  step(milliseconds: number): boolean {
    const share = 1 - Math.exp(-milliseconds / PACE);
    const { zoom } = this.surface.view;
    let isMoving = false;
    for (const one of this.all.values()) {
      const { at, draft } = one.hand;
      const [before, drawn] = [one.at, one.draft];
      one.at = at && nearer(before, at, share, zoom);
      one.draft = draft && nearer(drawn, draft, share, zoom);
      isMoving ||= one.at !== at || one.draft !== draft;
    }
    return isMoving;
  }
  /** Brings the names to where they belong in the window. */
  place(): void {
    const { surface } = this;
    const { view, pane } = surface;
    for (const one of this.all.values()) {
      const { by, hand, pointer, tag, at } = one;
      const isAlone = by.isAgent && (hand.does === "waits" || hand.does === "thinks");
      const isShown = at && !isAlone && performance.now() - one.when < QUIET;
      const color = css(this.colorOf(by));
      put(pointer, isShown ? onPane(view, pane, at) : undefined, color);
      const isTyping = hand.does === "types";
      const rect = !isShown || isTyping ? this.rectOf(one) : undefined;
      const says = isTyping ? `${by.name} is typing` : by.name;
      if (tag.textContent !== says) {
        tag.textContent = says;
      }
      put(tag, rect && onPane(view, pane, [rect.x + rect.wide, rect.y]), color);
    }
  }
  private rectOf({ hand: { box } }: Other): ReturnType<typeof seenRect> {
    return box === undefined ? undefined : seenRect(this.surface, box);
  }
  /** Paints what they have selected, and what they are pulling. */
  mark(over: Over): void {
    for (const one of this.all.values()) {
      const [color, rect] = [this.colorOf(one.by), this.rectOf(one)];
      if (rect) {
        // Around one's own ring, in case both have selected the same box.
        over.box(rect, { edge: color, line: 2, out: 6, round: 8 * over.view.zoom + 6 });
      }
      if (one.draft) {
        const [x, y, wide, high] = one.draft;
        const look = { edge: color, fill: faded(color, 0.1), line: 1.5, round: 6 };
        over.box({ x, y, wide, high }, look);
      }
    }
  }
  close(): void {
    clearTimeout(this.timer);
    this.leave();
  }
}
/** An arrow that points up and to the left, and the star of an agent. The style shows one of them, or both. */
const POINTER =
  '<svg viewBox="0 0 16 18"><path d="M1 1l5 15 2.6-6.4L15 7z"/></svg>' +
  '<svg class="star" viewBox="0 0 12 12"><path d="M6 0l1.5 4.5L12 6 7.5 7.5 6 12 4.5 7.5 0 6l4.5-1.5z"/></svg>';

/** Some of the way there, or all of it when nobody would see the rest. */
function nearer<T extends readonly number[]>(
  now: T | undefined,
  goal: T,
  share: number,
  zoom: number,
): T {
  const next = now && goal.map((to, k) => (now[k] ?? to) + (to - (now[k] ?? to)) * share);
  const isThere = !next || next.every((one, k) => Math.abs((goal[k] ?? 0) - one) * zoom < 0.5);
  return isThere ? goal : (next as unknown as T);
}
function put(element: HTMLElement, at: Point | undefined, color: string): void {
  element.hidden = at === undefined;
  if (at) {
    element.style.setProperty("--own", color);
    element.style.translate = `${Math.round(at[0])}px ${Math.round(at[1])}px`;
  }
}
