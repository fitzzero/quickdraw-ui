// Copying and pasting. The keys come as events of the browser, and a button asks for its clipboard right in the press.
// A chat gets plain text, and a board also the box as it stands on this one, so that it repeats the same parts.
import { clipHere, clipNote, clipOf } from "#board/clip";
import { forAgent } from "#board/for-agent";
import { pasted } from "#board/paste";
import type { Point } from "#board/rect";
import type { Lies } from "#board/rows";
import { remove } from "#web/board/changes";
import type { Field } from "#web/board/field";
import type { Panel } from "#web/board/panel";
import { homeOf } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** What goes on the clipboard: for everybody, and as it stands on this board. */
interface Clip {
  readonly plain: string;
  readonly own?: string;
}
type Key = "copy" | "cut" | "paste";

const PLAIN = "text/plain";
/** The name of the second entry. When a button writes it, a browser only knows it with `web` before it. */
const OWN = "application/x-quickdraw";
const WEB = `web ${OWN}`;

const COPIED = "Copied.";
const FOR_AGENT = "The whole board is copied. Paste it into any chat, and say what you want.";
const NOT_COPIED = "This browser doesn't let a page copy anything.";
const NOT_READ = "This browser doesn't let a page read what you've copied. Press Ctrl+V.";

export class Clipboard {
  private readonly surface: Surface;
  private readonly field: Field;
  private readonly panel: Panel;
  private readonly signal: AbortSignal;
  /** Where the mouse is over the board, in the window. A finger isn't anywhere once it's up. */
  private mouse: Point | undefined;
  /** What was copied last here. Not every browser keeps the second entry. */
  private last: Clip | undefined;
  /** What a button copies by the event of the key. */
  private next: Clip | undefined;
  private count = 0;

  constructor(surface: Surface, field: Field, panel: Panel, signal: AbortSignal) {
    [this.surface, this.field] = [surface, field];
    [this.panel, this.signal] = [panel, signal];
    // Firefox sends them to the page, whatever has the focus.
    document.addEventListener("copy", (event) => this.give(event, "copy"), { signal });
    document.addEventListener("cut", (event) => this.give(event, "cut"), { signal });
    document.addEventListener("paste", (event) => this.take(event), { signal });
    for (const key of ["copy", "cut", "paste"] as const) {
      // With nothing marked, Safari only goes on when a page says here that it knows what to do.
      document.addEventListener(
        `before${key}`,
        (event) => {
          if (this.isFor(key)) {
            event.preventDefault();
          }
        },
        { signal },
      );
    }
    for (const name of ["move", "leave"] as const) {
      panel.canvas.addEventListener(
        `pointer${name}`,
        ({ pointerType, clientX, clientY }) => {
          const isThere = name === "move" && pointerType !== "touch";
          this.mouse = isThere ? [clientX, clientY] : undefined;
        },
        { signal, passive: true },
      );
    }
  }

  // --- the keys

  /**
   * Whether this key is for the board. In a field, all of them are for the words there, and in the panel of the threads
   * as well. And words that somebody has marked are what they want to copy.
   */
  private isFor(key: Key): boolean {
    const { surface, field, panel } = this;
    const { picked, noted = "", copy, act, canDraw, talk } = surface;
    const { focused } = panel;
    const isHere = focused !== null && !focused.matches("input, textarea") && !talk?.hasFocus;
    if (!isHere || field.isOpen || act || (key !== "copy" && !canDraw)) {
      return false;
    }
    // An arrow alone is nothing that one could paste.
    const isSelected = picked !== undefined || copy.notes.has(noted);
    return key === "paste" || (isSelected && !String(document.getSelection()));
  }
  private give(event: ClipboardEvent, key: "copy" | "cut"): void {
    const clip = this.next ?? (this.isFor(key) ? this.selected(key === "cut") : undefined);
    const { clipboardData } = event;
    if (!clip || !clipboardData) {
      return;
    }
    event.preventDefault();
    clipboardData.setData(PLAIN, clip.plain);
    if (clip.own !== undefined) {
      clipboardData.setData(OWN, clip.own);
    }
    [this.last, this.next] = [clip, undefined];
    if (key === "cut") {
      remove(this.surface);
    }
  }
  private take(event: ClipboardEvent): void {
    const { clipboardData } = event;
    if (clipboardData && this.isFor("paste")) {
      event.preventDefault();
      const own = clipboardData.getData(OWN) || clipboardData.getData(WEB);
      this.draw({ plain: clipboardData.getData(PLAIN), ...(own !== "" && { own }) });
    }
  }
  /** What is selected, as text. */
  private selected(isCut = false): Clip | undefined {
    const { picked, noted = "", copy } = this.surface;
    const { shown, notes } = copy;
    if (picked !== undefined) {
      return { plain: clipOf(shown, picked), own: clipHere(shown, picked, isCut) };
    }
    const says = notes.get(noted)?.says;
    return says === undefined ? undefined : { plain: says, own: clipNote(says) };
  }

  // --- the buttons

  copy(): void {
    const clip = this.selected();
    if (clip) {
      void this.write(clip, COPIED);
    }
  }
  cut(): void {
    if (this.selected()) {
      this.copy();
      remove(this.surface);
    }
  }
  /** Some words that have nothing to do with the drawing, such as the address of a box. */
  copyWords(plain: string): void {
    void this.write({ plain }, COPIED);
  }
  /** All of the board, and before that how an agent reads and changes it. */
  copyForAgent(): void {
    void this.write({ plain: forAgent(this.lies) }, FOR_AGENT);
  }
  async paste(): Promise<void> {
    const clip = await readAll().catch(() => undefined);
    if (this.signal.aborted) {
      return;
    }
    if (clip) {
      this.draw(clip);
    } else {
      this.panel.say(NOT_READ);
    }
  }
  private async write(clip: Clip, says: string): Promise<void> {
    const isDone = (await writeAll(clip)) || this.writeByKey(clip);
    if (!this.signal.aborted) {
      this.last = isDone ? clip : this.last;
      this.panel.say(isDone ? says : NOT_COPIED);
    }
  }
  /** The old way. It also works on a page without https. */
  private writeByKey(clip: Clip): boolean {
    this.next = clip;
    // The event comes before this is over, and takes it.
    document.execCommand("copy");
    const isDone = this.next === undefined;
    this.next = undefined;
    return isDone;
  }

  // --- on the board

  private get lies(): Lies {
    const { copy, sheets } = this.surface;
    const { shown: tree, places, notes } = copy;
    return { tree, places, notes, sizeOf: (page, other) => sheets.sizeOf(page, other) };
  }
  private draw({ plain, own }: Clip): void {
    const { surface, panel, last } = this;
    const isLast = own === undefined && last !== undefined && flat(last.plain) === flat(plain);
    const target = { at: this.at, into: surface.picked, states: surface.states };
    const made = pasted(this.lies, plain, target, this.newId, isLast ? last.own : own);
    if ("says" in made) {
      panel.say(made.says);
      return;
    }
    // The last one can have had a mistake in it.
    panel.hush();
    const { changes, beside, picks } = made;
    if (surface.make(changes, beside, true) && picks !== undefined) {
      this.show(picks);
    }
  }
  /** The point of the board below the mouse. Without one, it's the middle of what one sees. */
  private get at(): Point {
    const { mouse, surface, panel } = this;
    const { left, top } = panel.board.getBoundingClientRect();
    const { x, y } = surface.view;
    return mouse ? surface.pointAt([mouse[0] - left, mouse[1] - top]) : [x, y];
  }
  /** No other page gives anything the same number. */
  private readonly newId = (): string => {
    this.count += 1;
    return `${this.surface.copy.page}:${Date.now().toString(36)}.${this.count}`;
  };
  /** Selects what has come, and brings it into sight. For something that somebody says at a box, that's the box. */
  private show(what: string): void {
    const { surface } = this;
    const { copy, sentences } = surface;
    const note = copy.notes.get(what);
    const path = note ? note.on : copy.whereIs(what);
    if (path === undefined) {
      surface.note(what);
    } else {
      surface.pick(path);
    }
    const sheet = surface.sheetNamed(path?.split(".")[0]);
    const rect = path !== undefined && sheet ? homeOf(sheet, path) : sentences.named(what)?.rect;
    if (rect) {
      surface.reveal(rect);
    }
  }
}

/** Windows gives every line another end. */
const flat = (text: string): string => text.replaceAll("\r\n", "\n").trimEnd();

// --- the browser's clipboard. A page without https has none, and a browser can refuse it.

type Asked = Partial<Navigator>["clipboard"];
const blobOf = (text: string, type: string): Blob => new Blob([text], { type });

/** Says whether it's there now. */
async function writeAll({ plain, own }: Clip): Promise<boolean> {
  const clipboard: Asked = navigator.clipboard;
  if (!clipboard) {
    return false;
  }
  const isKnown = typeof ClipboardItem !== "undefined" && ClipboardItem.supports?.(WEB);
  try {
    // Nothing may wait before this, or the press is over.
    await (own !== undefined && isKnown
      ? clipboard.write([
          new ClipboardItem({ [PLAIN]: blobOf(plain, PLAIN), [WEB]: blobOf(own, WEB) }),
        ])
      : clipboard.writeText(plain));
    return true;
  } catch {
    return false;
  }
}
/** What is there. Nothing comes back when the browser has no way for that, and it throws when it's refused. */
async function readAll(): Promise<Clip | undefined> {
  const clipboard: Asked = navigator.clipboard;
  if (!clipboard?.read) {
    return clipboard?.readText && { plain: await clipboard.readText() };
  }
  const items = await clipboard.read();
  const textOf = async (type: string): Promise<string> => {
    const item = items.find(({ types }) => types.includes(type));
    return item ? (await item.getType(type)).text() : "";
  };
  const [plain, own] = await Promise.all([textOf(PLAIN), textOf(WEB)]);
  return { plain, ...(own !== "" && { own }) };
}
