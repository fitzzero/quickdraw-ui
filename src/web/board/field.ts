// Typing: a field of the browser that lies right over the name of a box, or over the sentence that somebody
// writes on the board. The browser does everything about words, on a phone as well.
import { isGiven } from "#board/labels";
import type { Point, Rect } from "#board/rect";
import { onPane } from "#board/view";
import { entryAt } from "#bones/address";
import { speaks } from "#bones/tree";
import type { Follow, Tells } from "#web/board/act";
import { seenRect } from "#web/board/aim";
import { say, writeIn } from "#web/board/changes";
import { WIDEST } from "#web/board/sentences";
import type { Surface } from "#web/board/surface";

/** What somebody is typing: what a box says, or only its name, or a sentence on the board. */
type Typed =
  | { readonly path: string; readonly isName: boolean }
  | { readonly note: string; readonly at: Point };

/** With smaller letters, an iPhone comes closer by itself. */
const LEAST = 16;
/** The room beside its words. */
const PAD = 6;

export class Field {
  readonly element = document.createElement("textarea");
  private readonly surface: Surface;
  /** Called when nobody types any more. `isLeft` says that somebody has gone somewhere else with the focus. */
  private readonly onEnd: (isLeft: boolean) => void;
  private typed: Typed | undefined;
  /** Where it lies over the board, while somebody types. */
  placed: Rect | undefined;

  constructor(surface: Surface, signal: AbortSignal, onEnd: (isLeft: boolean) => void) {
    [this.surface, this.onEnd] = [surface, onEnd];
    const { element } = this;
    element.hidden = true;
    element.rows = 1;
    element.spellcheck = false;
    element.enterKeyHint = "done";
    element.setAttribute("autocapitalize", "sentences");
    element.addEventListener("keydown", (event) => this.key(event), { signal });
    element.addEventListener("blur", () => this.leave(), { signal });
    element.addEventListener("input", () => surface.ears.wake(), { signal });
  }
  get isOpen(): boolean {
    return this.typed !== undefined;
  }
  /** Whether somebody types this sentence right now. Then the field shows it. */
  isAt(note: string): boolean {
    return this.typed !== undefined && "note" in this.typed && this.typed.note === note;
  }
  /** What others see of it. Nobody can take a box away while somebody types in it. */
  get tells(): Tells | undefined {
    const { typed } = this;
    return typed && { does: "types", ...("path" in typed && { box: typed.path }) };
  }
  /**
   * What a box says, or its name, if that's all it has. `first` is the letter that somebody has typed already.
   * With `isName`, it's the name in any case.
   */
  write(path: string, first = "", isName = false): void {
    const box = entryAt(this.surface.copy.shown, path)?.box;
    if (!box) {
      return;
    }
    const isSpoken = speaks(box.kind) && !isName;
    // Whoever names something for the first time begins with an empty field.
    const says = isSpoken ? (box.words ?? "") : isGiven(box) ? "" : box.name;
    this.open({ path, isName }, first || says, isSpoken ? "What it says" : box.name);
    if (first === "") {
      this.element.select();
    }
  }
  /** A sentence that is there already goes on at its end. */
  change(note: string, more = ""): void {
    const one = this.surface.sentences.named(note);
    if (one) {
      const { x, y } = one.rect;
      this.open({ note, at: [x, y] }, one.says + more, "Write");
    }
  }
  /** A new sentence, on a line that somebody has drawn. No other page gives it the same number. */
  writeOn(at: Point): void {
    const { page } = this.surface.copy;
    this.open({ note: `${page}:${Date.now().toString(36)}`, at }, "", "Write");
  }
  /** Somebody has given a box around this one another name, or moved it. */
  follow(to: Follow): void {
    if (this.typed && "path" in this.typed) {
      this.typed = { ...this.typed, path: to(this.typed.path) };
    }
  }
  private open(typed: Typed, says: string, hint: string): void {
    const { element, surface } = this;
    this.typed = typed;
    element.value = says;
    element.placeholder = hint;
    const isSentence = "note" in typed;
    element.className = isSentence ? "sentence" : "";
    element.setAttribute("aria-label", isSentence ? "Sentence" : hint);
    element.hidden = false;
    this.place();
    // Before the press is over, or an iPhone opens no keyboard.
    element.focus({ preventScroll: true });
    element.setSelectionRange(says.length, says.length);
    surface.ears.refresh();
    surface.ears.wake();
  }
  /**
   * Somebody has gone somewhere else with the focus. While that is another window, the field just waits. The
   * browser only knows a moment later which one it is.
   */
  private leave(): void {
    setTimeout(() => {
      const { activeElement } = this.element.getRootNode() as ShadowRoot;
      if (document.hasFocus() && activeElement !== this.element) {
        this.finish(true, true);
      }
    });
  }
  /** Takes the words over, or leaves everything as it was. */
  finish(isKept = true, isLeft = false): void {
    const { typed, element, surface } = this;
    if (!typed) {
      return;
    }
    [this.typed, this.placed] = [undefined, undefined];
    element.hidden = true;
    element.blur();
    if (isKept && "path" in typed) {
      writeIn(surface, typed.path, element.value.trim(), typed.isName);
    } else if (isKept && "note" in typed) {
      say(surface, typed.note, element.value, typed.at);
    }
    this.onEnd(isLeft);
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
    if ("note" in typed) {
      this.placeOn(typed.at, typed.note);
      return;
    }
    const { view, pane } = surface;
    const rect = seenRect(surface, typed.path);
    if (rect) {
      const [x, y] = onPane(view, pane, [rect.x, rect.y]);
      const seen = { x, y, wide: rect.wide * view.zoom, high: rect.high * view.zoom };
      this.placeOver(typed.path, seen);
    }
  }
  /** A sentence stands in the field as it's going to stand on the board, with as many lines. */
  private placeOn(at: Point, note: string): void {
    const { surface, element } = this;
    const { view, pane, sentences } = surface;
    const { size, line } = sentences.letters;
    const { rect, lines } = sentences.of(note, element.value, at);
    const zoom = Math.max(LEAST / size, view.zoom);
    const [x, y] = onPane(view, pane, at);
    // Behind the last letter there has to be room for the caret, and for the next letter.
    const own = lines.length > 1 ? WIDEST : Math.min(WIDEST, Math.max(200, rect.wide + size));
    this.style(
      { x: x - PAD, y, wide: own * zoom + 1 + PAD * 2, high: rect.high * zoom },
      { size: size * zoom, line: line * zoom, align: "left" },
    );
  }
  /** The name of a page stands above it, that of an empty box in its middle, and any other one at its edge. */
  private placeOver(path: string, { x, y, wide, high }: Rect): void {
    const box = entryAt(this.surface.copy.shown, path)?.box;
    const line = LEAST * 1.75;
    const own = Math.max(120, Math.min(260, wide - 12));
    const letters = { size: LEAST, line, align: "left" } as const;
    if (!path.includes(".")) {
      const rect = { x: x - PAD, y: y - line - 4, wide: Math.max(160, own), high: line };
      this.style(rect, letters);
    } else if (box?.inside) {
      this.style({ x: x + 4, y: y - line / 2, wide: own, high: line }, letters);
    } else {
      const [left, top] = [x + (wide - own) / 2, y + (high - line) / 2];
      this.style({ x: left, y: top, wide: own, high: line }, { ...letters, align: "center" });
    }
  }
  private style(
    { x, y, wide, high }: Rect,
    { size, line, align }: { size: number; line: number; align: "left" | "center" },
  ): void {
    const { pane } = this.surface;
    const left = Math.max(6, Math.min(x, pane.wide - wide - 6));
    const top = Math.max(6, Math.min(y, pane.high - high - 6));
    this.placed = { x: left, y: top, wide, high };
    Object.assign(this.element.style, {
      ...{ transform: `translate(${Math.round(left)}px,${Math.round(top)}px)` },
      ...{ width: `${Math.round(wide)}px`, height: `${Math.round(high)}px` },
      ...{ fontSize: `${size}px`, lineHeight: `${line}px`, textAlign: align },
    });
  }
}
