// Typing: a field of the browser that lies right over the name of a box, over the sentence that somebody writes on
// the board, or in the bubble where somebody answers. The browser does everything about words, on a phone as well.
import { isGiven } from "#board/labels";
import type { Point, Rect } from "#board/rect";
import { onPane, reveal } from "#board/view";
import { arrowAt, arrowNow, entryAt, find } from "#bones/address";
import { speaks } from "#bones/tree";
import type { Follow, Tells } from "#web/board/act";
import { seenAt } from "#web/board/arrow-words";
import { say, sayAt, type Saying, tell, writeIn } from "#web/board/changes";
import { WIDEST } from "#web/board/sentences";
import type { Surface } from "#web/board/surface";

/**
 * What somebody is typing: what a box says or only its name, a word at its corner, a sentence on the board, what an arrow
 * does, or something at a box.
 */
type Typed =
  | { readonly path: string; readonly isName: boolean }
  | { readonly path: string; readonly then: (path: string, words: string) => void }
  | { readonly note: string; readonly at: Point }
  | { readonly led: string; readonly isNew: boolean }
  | Saying;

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
  /** Whether somebody types this sentence right now, or what this arrow does. Then the field shows it. */
  isAt(note: string): boolean {
    return Object.values(this.typed ?? {}).includes(note);
  }
  /** What others see of it. Nobody can take a box away while somebody types in it. */
  get tells(): Tells | undefined {
    const { typed, saying } = this;
    const box = typed && "path" in typed ? typed.path : saying?.on;
    return typed && { does: "types", ...(box !== undefined && { box }) };
  }
  /** What somebody is about to say at a box. */
  get saying(): Saying | undefined {
    const { typed } = this;
    return typed && "on" in typed ? typed : undefined;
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
    if (box.same !== undefined && !isName) {
      // Whatever somebody presses on in there belongs to the part itself. So they don't mean the name of this one.
      const [page] = find(this.surface.copy.shown, box.same).path.split(".");
      this.surface.ears.say(`That is drawn on ${page}. "Go there" shows it.`);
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
  /** Asks for a word at the corner of this box, such as the name of a new state. */
  ask(path: string, hint: string, then: (path: string, words: string) => void): void {
    this.open({ path, then }, "", hint);
  }
  /** A sentence that is there already goes on at its end. What an arrow does is short, so that begins anew. */
  change(note: string, more = "", isNew = false): void {
    const { sentences, copy } = this.surface;
    const [one, arrow] = [sentences.named(note), arrowAt(copy.shown, note)];
    if (one) {
      const { x, y } = one.rect;
      this.open({ note, at: [x, y] }, one.says + more, "Write");
    } else if (arrow) {
      this.open({ led: note, isNew }, more || arrow.does, "What does it do?");
      if (more === "") {
        this.element.select();
      }
    }
  }
  /** A new sentence on the board, such as on a line that somebody has drawn. */
  writeOn(at: Point): void {
    this.open({ note: this.newId, at }, "", "Write");
  }
  /** The same in the middle of the window. With a page there, it's the nearest place beside that. */
  writeInTheMiddle(): void {
    const { surface } = this;
    const { view, pane } = surface;
    const [wide, high] = [200, surface.sentences.letters.line];
    const [x, y] = surface.freeSpot({ x: view.x - wide / 2, y: view.y - high / 2, wide, high });
    surface.goTo(reveal(view, pane, { x, y, wide, high }, 0));
    this.writeOn([x, y]);
  }
  /** Something to say at this box, or the answer to a question there. */
  sayAt(on: string, answers?: string): void {
    const [id, isAnswer] = [this.newId, answers !== undefined];
    const saying = { id, on, ...(isAnswer && { answers }) };
    this.open(saying, "", isAnswer ? "Answer" : "Say something");
  }
  /** No other page gives anything the same number. */
  private get newId(): string {
    return `${this.surface.copy.page}:${Date.now().toString(36)}`;
  }
  /** Somebody has given a box around this one another name, or moved it. */
  follow(to: Follow): void {
    const { typed } = this;
    if (typed && "path" in typed) {
      this.typed = { ...typed, path: to(typed.path) };
    } else if (typed && "led" in typed) {
      this.typed = { ...typed, led: arrowNow(typed.led, to) };
    } else if (typed && "on" in typed) {
      this.typed = { ...typed, on: to(typed.on) };
    }
  }
  private open(typed: Typed, says: string, hint: string): void {
    const { element, surface } = this;
    this.typed = typed;
    element.value = says;
    element.placeholder = hint;
    const isSentence = "note" in typed;
    element.className = isSentence ? "sentence" : "on" in typed ? "words" : "";
    element.setAttribute("aria-label", isSentence ? "Sentence" : hint);
    element.hidden = false;
    // A bubble makes room for it first.
    surface.ears.refresh();
    this.place();
    // Before the press is over, or an iPhone opens no keyboard.
    element.focus({ preventScroll: true });
    element.setSelectionRange(says.length, says.length);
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
    if (isKept && "then" in typed) {
      typed.then(typed.path, element.value);
    } else if (isKept && "isName" in typed) {
      writeIn(surface, typed.path, element.value.trim(), typed.isName);
    } else if (isKept && "note" in typed) {
      say(surface, typed.note, element.value, typed.at);
    } else if (isKept && "led" in typed) {
      tell(surface, typed.led, element.value, typed.isNew);
    } else if (isKept && "on" in typed) {
      sayAt(surface, typed, element.value);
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
    if (typed && "note" in typed) {
      this.placeOn(typed.at, typed.note);
      return;
    }
    // Something at a box stands in its bubble, and that says where.
    if (!typed || "on" in typed) {
      return;
    }
    const seen = seenAt(surface, "led" in typed ? typed.led : typed.path);
    if (seen && "then" in typed) {
      this.placeAtCorner(typed.path, seen);
    } else if (seen) {
      this.placeOver("led" in typed ? undefined : typed.path, seen);
    }
  }
  /** Where the states of a box stand. For a page, that's above it. */
  private placeAtCorner(path: string, { x, y, wide }: Rect): void {
    const [own, line] = [130, LEAST * 1.75];
    const isPage = !path.includes(".");
    const rect = { x: x + wide - own - 4, y: isPage ? y - line - 4 : y - line / 2, wide: own };
    this.style({ ...rect, high: line }, { size: LEAST, line, align: "left" });
  }
  /** A bubble has room for it here, and goes up for a phone's keyboard by itself. So the view needn't. */
  placeIn(slot: Rect): void {
    this.style(slot, { size: LEAST, line: 22, align: "left" });
    this.placed = undefined;
  }
  /** A sentence stands in the field as it's going to stand on the board, with as many lines. */
  private placeOn(at: Point, note: string): void {
    const { surface, element } = this;
    const { view, pane, sentences } = surface;
    const { size, line } = sentences.letters;
    const { rect, lines } = sentences.of(note, element.value, at);
    const zoom = Math.max(LEAST / size, view.zoom);
    // From afar, one sees it larger than it is, so it begins somewhere else there.
    const seen = sentences.from(view.zoom).find(({ id }) => id === note)?.rect;
    const [x, y] = onPane(view, pane, seen ? [seen.x, seen.y] : at);
    // Behind the last letter there has to be room for the caret, and for the next letter.
    const own = lines.length > 1 ? WIDEST : Math.min(WIDEST, Math.max(200, rect.wide + size));
    this.style(
      { x: x - PAD, y, wide: own * zoom + 1 + PAD * 2, high: rect.high * zoom },
      { size: size * zoom, line: line * zoom, align: "left" },
    );
  }
  /**
   * The name of a page stands above it, that of an empty box in its middle, and any other one at its edge. What an
   * arrow does has no path. It stands where the arrow has its words, and one still sees both ends of a long piece.
   */
  private placeOver(path: string | undefined, { x, y, wide, high }: Rect): void {
    const box = entryAt(this.surface.copy.shown, path ?? "")?.box;
    const line = LEAST * 1.75;
    const [least, beside] = path ? [120, 12] : [150, 70];
    const own = Math.max(least, Math.min(260, wide - beside));
    const letters = { size: LEAST, line, align: "left" } as const;
    if (path?.includes(".") === false) {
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
