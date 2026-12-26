// Typing: a field of the browser that lies right over the name of a box, or over the sentence that somebody
// writes on the board. The browser does everything about words, on a phone as well.
import type { Rect } from "#board/rect";
import { onPane } from "#board/view";
import { speaks } from "#board/write";
import { entryAt } from "#bones/address";
import { seenRect } from "#web/board/aim";
import type { Surface } from "#web/board/surface";

/** What somebody is typing: the name of a box, or a sentence on the board. */
type Typed =
  | { readonly path: string }
  | { readonly note: string; readonly at: readonly [x: number, y: number]; readonly wide: number };

/** Names that nobody has chosen. Whoever writes begins with an empty field. */
const GIVEN = /^(Box|Page|Top|Bottom|Left|Right)( \d+)?$/;
/** A sentence on the board, larger than all names. */
export const SENTENCE = { size: 22, weight: 600, line: 30 } as const;
/** With smaller letters, an iPhone comes closer by itself. */
const LEAST = 16;

export class Field {
  readonly element = document.createElement("textarea");
  private readonly surface: Surface;
  private typed: Typed | undefined;

  constructor(surface: Surface, signal: AbortSignal) {
    this.surface = surface;
    const { element } = this;
    element.hidden = true;
    element.rows = 1;
    element.spellcheck = false;
    element.enterKeyHint = "done";
    element.setAttribute("autocapitalize", "sentences");
    element.addEventListener("keydown", (event) => this.key(event), { signal });
    element.addEventListener("blur", () => this.finish(), { signal });
    element.addEventListener("input", () => surface.ears.wake(), { signal });
  }
  get isOpen(): boolean {
    return this.typed !== undefined;
  }
  /** Whether somebody types this sentence right now. Then the field shows it. */
  isAt(note: string): boolean {
    return this.typed !== undefined && "note" in this.typed && this.typed.note === note;
  }
  /** `first` is the letter that somebody has typed already. */
  write(path: string, first = ""): void {
    const box = entryAt(this.surface.copy.shown, path)?.box;
    if (!box) {
      return;
    }
    const isSpoken = speaks(box.kind);
    const says = isSpoken ? (box.words ?? "") : GIVEN.test(box.name) ? "" : box.name;
    this.open({ path }, first || says, isSpoken ? "What it says" : box.name);
    if (first) {
      this.element.setSelectionRange(first.length, first.length);
    }
  }
  /** A new sentence, or one that is there already. */
  writeOn(note: string, at: readonly [number, number], wide: number, says = ""): void {
    this.open({ note, at, wide }, says, "Write");
  }
  private open(typed: Typed, says: string, hint: string): void {
    const { element, surface } = this;
    this.typed = typed;
    element.value = says;
    element.placeholder = hint;
    element.hidden = false;
    this.place();
    // Before the press is over, or an iPhone opens no keyboard.
    element.focus({ preventScroll: true });
    element.select();
    surface.ears.wake();
  }
  /** Takes the words over, or leaves everything as it was. */
  finish(isKept = true): void {
    const { typed, element, surface } = this;
    if (!typed) {
      return;
    }
    this.typed = undefined;
    element.hidden = true;
    element.blur();
    const says = element.value.trim();
    if (isKept && "path" in typed) {
      surface.write(typed.path, says);
    } else if (isKept && "note" in typed) {
      const before = surface.copy.notes.get(typed.note);
      if (says !== (before?.says ?? "")) {
        const [x, y] = typed.at;
        const note = { id: typed.note, says: says === "" ? null : says, at: [x, y] as const };
        surface.make([], { notes: [note] });
      }
    }
    surface.ears.refresh();
    surface.ears.wake();
  }
  private key(event: KeyboardEvent): void {
    // The board has keys of its own, and these belong to the field.
    event.stopPropagation();
    if (event.isComposing) {
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.finish();
    } else if (event.key === "Escape") {
      this.finish(false);
    }
  }

  /** The field goes along with the board. It's called with each picture. */
  place(): void {
    const { typed, surface } = this;
    if (!typed) {
      return;
    }
    const { view, pane } = surface;
    if ("note" in typed) {
      const [x, y] = onPane(view, pane, typed.at);
      const size = Math.max(LEAST, SENTENCE.size * view.zoom);
      const wide = Math.max(240, typed.wide * view.zoom);
      this.style({ x, y, wide, high: size * 1.5 }, size, "left");
      this.element.style.fontWeight = String(SENTENCE.weight);
      return;
    }
    this.element.style.fontWeight = "";
    const rect = seenRect(surface, typed.path);
    if (rect) {
      const [x, y] = onPane(view, pane, [rect.x, rect.y]);
      const seen = { x, y, wide: rect.wide * view.zoom, high: rect.high * view.zoom };
      this.placeOver(typed.path, seen);
    }
  }
  /** The name of a page stands above it, that of an empty box in its middle, and any other one at its edge. */
  private placeOver(path: string, { x, y, wide, high }: Rect): void {
    const box = entryAt(this.surface.copy.shown, path)?.box;
    const line = LEAST * 1.75;
    const own = Math.max(120, Math.min(260, wide - 12));
    if (!path.includes(".")) {
      this.style(
        { x: x - 6, y: y - line - 4, wide: Math.max(160, own), high: line },
        LEAST,
        "left",
      );
    } else if (box?.inside) {
      this.style({ x: x + 4, y: y - line / 2, wide: own, high: line }, LEAST, "left");
    } else {
      const [left, top] = [x + (wide - own) / 2, y + (high - line) / 2];
      this.style({ x: left, y: top, wide: own, high: line }, LEAST, "center");
    }
  }
  private style({ x, y, wide, high }: Rect, size: number, align: string): void {
    const { pane } = this.surface;
    const left = Math.max(6, Math.min(x, pane.wide - wide - 6));
    const top = Math.max(6, Math.min(y, pane.high - high - 6));
    Object.assign(this.element.style, {
      ...{ transform: `translate(${Math.round(left)}px,${Math.round(top)}px)` },
      ...{ width: `${Math.round(wide)}px`, height: `${Math.round(high)}px` },
      ...{ fontSize: `${size}px`, lineHeight: `${Math.round(high)}px`, textAlign: align },
    });
  }
}
