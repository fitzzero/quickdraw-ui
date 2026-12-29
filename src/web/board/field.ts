// Typing: a field of the browser that lies right over the name of a box, over the sentence that somebody writes on
// the board, or in the bubble where somebody answers. The browser does everything about words, on a phone as well.
import type { Point, Rect } from "#board/rect";
import { onPane } from "#board/view";
import { arrowAt, arrowNow, entryAt, find } from "#bones/address";
import type { Follow, Tells } from "#web/board/act";
import { seenAt } from "#web/board/arrow-words";
import { newNote, say, sayAt, type Saying, tell, writeIn } from "#web/board/changes";
import {
  type BoxStyle,
  LEAST,
  openingOf,
  PAD,
  styleForCorner,
  styleForOver,
  TypedPreview,
} from "#web/board/field-box";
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

export class Field {
  readonly element = document.createElement("textarea");
  private readonly surface: Surface;
  /** Called when nobody types any more. `isLeft` says that somebody has gone somewhere else with the focus. */
  private readonly onEnd: (isLeft: boolean) => void;
  private readonly preview = new TypedPreview();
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
    for (const name of ["input", "compositionupdate", "compositionend"] as const) {
      element.addEventListener(name, () => this.onInput(), { signal });
    }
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
  /** What a box says, or its name, if that's all it has. With `isName`, it's the name in any case. */
  write(path: string, isName = false): void {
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
    const [says, hint] = openingOf(box, isName);
    this.open({ path, isName }, says, hint);
    this.element.select();
  }
  /** Asks for a word at the corner of this box, such as the name of a new state. */
  ask(path: string, hint: string, then: (path: string, words: string) => void): void {
    this.open({ path, then }, "", hint);
  }
  /** A sentence that is there already goes on at its end. What an arrow does is short, so that begins anew. */
  change(note: string, isNew = false): void {
    const { sentences, copy } = this.surface;
    const [one, arrow] = [sentences.named(note), arrowAt(copy.shown, note)];
    if (one) {
      const { x, y } = one.rect;
      this.open({ note, at: [x, y] }, one.says, "Write");
    } else if (arrow) {
      this.open({ led: note, isNew }, arrow.does, "What does it do?");
      this.element.select();
    }
  }
  /** A new sentence on the board, such as on a line that somebody has drawn. */
  writeOn(at: Point): void {
    this.open({ note: newNote(this.surface), at }, "", "Write");
  }
  /** Something to say at this box, or the answer to a question there. */
  sayAt(on: string, answers?: string): void {
    const [id, isAnswer] = [newNote(this.surface), answers !== undefined];
    const saying = { id, on, ...(isAnswer && { answers }) };
    this.open(saying, "", isAnswer ? "Answer" : "Say something");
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
  /** Keeps the page's preview in line with what is typed, also after somebody else has drawn. */
  step(): void {
    const { typed } = this;
    this.preview.sync(
      this.surface,
      typed && "isName" in typed ? typed : undefined,
      this.element.value,
    );
  }
  private onInput(): void {
    this.step();
    this.surface.ears.wake();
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
    this.step();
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
  /** Takes the words over, or leaves everything as it was. Nothing says so when the board can't take a sentence like that. */
  finish(isKept = true, isLeft = false): boolean {
    const { typed, element, surface } = this;
    if (!typed) {
      return true;
    }
    let isTaken = true;
    this.preview.clear(surface);
    [this.typed, this.placed] = [undefined, undefined];
    element.hidden = true;
    element.blur();
    if (isKept && "then" in typed) {
      typed.then(typed.path, element.value);
    } else if (isKept && "isName" in typed) {
      writeIn(surface, typed.path, element.value.trim(), typed.isName);
    } else if (isKept && "note" in typed) {
      isTaken = say(surface, typed.note, element.value, typed.at);
    } else if (isKept && "led" in typed) {
      tell(surface, typed.led, element.value, typed.isNew);
    } else if (isKept && "on" in typed) {
      isTaken = sayAt(surface, typed, element.value);
    }
    this.onEnd(isLeft);
    surface.ears.refresh();
    surface.ears.wake();
    return isTaken;
  }
  private key(event: KeyboardEvent): void {
    // The board has keys of its own, and these belong to the field.
    event.stopPropagation();
    if (event.isComposing) {
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const { typed, element } = this;
      if (!this.finish() && typed) {
        // The board has just said why it can't take that. The words are still there, for whoever makes them shorter.
        this.open(typed, element.value, element.placeholder);
      }
    } else if (event.key === "Escape") {
      this.finish(false);
    }
  }

  /** The field goes along with the board. It's called with each picture. */
  place(): void {
    const { typed, surface, element } = this;
    if (typed && "note" in typed) {
      this.placeOn(typed.at, typed.note);
      return;
    }
    // Something at a box stands in its bubble, and that says where.
    if (!typed || "on" in typed) {
      return;
    }
    const shown = element.value || element.placeholder;
    const seen = seenAt(surface, "led" in typed ? typed.led : typed.path);
    if (seen && "then" in typed) {
      this.style(styleForCorner(surface, typed.path, shown, seen));
    } else if (seen) {
      const box = "isName" in typed ? typed : undefined;
      this.style(styleForOver(surface, box, shown, seen));
    }
  }
  /** A bubble has room for it here, and goes up for a phone's keyboard by itself. So the view needn't. */
  placeIn(slot: Rect): void {
    this.style({ rect: slot, size: LEAST, line: 22, align: "left" });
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
    this.style({
      rect: { x: x - PAD, y, wide: own * zoom + 1 + PAD * 2, high: rect.high * zoom },
      ...{ size: size * zoom, line: line * zoom, align: "left" },
    });
  }
  private style({
    rect,
    size,
    line,
    align,
    pad,
    weight,
    font,
    round,
    wraps,
    canGrowDown,
  }: BoxStyle): void {
    const { element, typed, surface } = this;
    const { pane } = surface;
    if (typed && !("note" in typed) && !("on" in typed)) {
      element.className = wraps ? "wrap" : "";
    }
    const wide = Math.min(rect.wide, Math.max(120, pane.wide - 12));
    Object.assign(element.style, {
      ...{ width: `${Math.ceil(wide)}px`, height: `${Math.ceil(rect.high)}px` },
      ...{ padding: pad ?? "", fontWeight: weight === undefined ? "" : `${weight}` },
      ...{
        fontFamily: font ?? "",
        borderRadius: round === undefined ? "" : `${Math.round(round)}px`,
      },
      ...{ fontSize: `${size}px`, lineHeight: `${line}px`, textAlign: align },
    });
    const high =
      canGrowDown && element.scrollHeight > Math.ceil(rect.high) + 1
        ? element.scrollHeight
        : rect.high;
    const left = Math.max(6, Math.min(rect.x, pane.wide - wide - 6));
    const top = Math.max(6, Math.min(rect.y, pane.high - high - 6));
    this.placed = { x: left, y: top, wide, high };
    Object.assign(element.style, {
      height: `${Math.ceil(high)}px`,
      transform: `translate(${Math.round(left)}px,${Math.round(top)}px)`,
    });
    if (element.scrollWidth <= element.clientWidth + 1) {
      element.scrollLeft = 0;
    }
    if (wraps && element.scrollHeight <= element.clientHeight + 1) {
      element.scrollTop = 0;
    }
  }
}
