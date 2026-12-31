// The fields of a page: what stands in them, and how high those get that grow with what somebody writes. Its tables belong to that,
// because their columns are as wide as what is in them. And so does whatever somebody chooses out of a list.
import { isSecret } from "#bones/takes";
import { type Part, typedIn } from "#engine/given";
import { choiceKit, tableKit } from "#engine/kits";
import { highWith } from "#engine/lines";
import type { Cell } from "#engine/page";
import { COMES, GOES } from "#twin/colors";
import { lying } from "#web/angles";
import { type FieldElement, unheard } from "#web/focus";
import type { Choices, Tables } from "#web/kits";
import type { Spot, Twin } from "#web/twin";

type Full = Cell["look"];
type Entry = FieldElement | HTMLSelectElement;

export class Fields {
  /** The one in which somebody is putting a word together out of several keys, as in Japanese. */
  composing: Element | undefined;
  /** One that shows what somebody typed. By the next picture, it's what the state says. */
  typed: Spot | undefined;
  /** Only in an app that has one somewhere. */
  readonly tables: Tables | undefined;
  readonly choices: Choices | undefined;
  private readonly twin: Twin;
  /** How many lines stood in each field that grows when the page was laid out last. */
  private readonly lines = new WeakMap<Element, number>();
  /** Those in which something else stands since then. */
  private written: readonly Spot[] = [];
  constructor(twin: Twin) {
    this.twin = twin;
    const [{ player: tables }, { player: choices }] = [tableKit(), choiceKit()];
    this.tables = tables ? new (tables as typeof Tables)(twin) : undefined;
    this.choices = choices ? new (choices as typeof Choices)(twin) : undefined;
  }

  /** The element that takes the typing. Some fields have it one step further in. */
  elementAt(part: Part, at: number): FieldElement {
    const element = this.twin.elementAt(part, at);
    return (element.firstElementChild ?? element) as FieldElement;
  }
  /**
   * A box has its element from here on. A password never stands in the HTML. So it comes here, unless somebody has typed one already, or a
   * browser has. And what there is to choose from can be too much for the beginning.
   */
  begin(part: Part, { at, box }: Cell): void {
    if (box.kind === "choice") {
      this.choices?.begin({ part, at });
    }
    const value = isSecret(box.takes) ? valueOf(part, at) : "";
    if (value !== "" && this.elementAt(part, at).value === "") {
      this.elementAt(part, at).value = value;
    }
  }
  /** Whether a field shows something else than what code gives, because somebody has just typed it. */
  isTyped({ part, at }: Spot): boolean {
    const field = this.elementAt(part, at);
    return field !== this.composing && field.value !== valueOf(part, at);
  }
  /** Brings what stands in a field or a choice in line with what code gives. Says whether the picture shows that. */
  write({ part, at }: Spot): boolean {
    if (part.list.cells[at]?.box.kind === "choice") {
      return this.choices?.write({ part, at }) === true;
    }
    const field = this.elementAt(part, at);
    if (this.typed?.part === part && this.typed.at === at) {
      this.typed = undefined;
    }
    if (field.readOnly && field === this.composing) {
      // Code has turned it off in the middle of a word. That ends the word, and Chrome doesn't say so.
      this.composing = undefined;
    }
    if (!this.isTyped({ part, at }) || unheard.has(field)) {
      return false;
    }
    const value = valueOf(part, at);
    const isTyping = field.matches(":focus");
    // The cursor stays where it is, counted from the end: what somebody typed stands before it.
    const behind = field.value.length - (field.selectionEnd ?? 0);
    field.value = value;
    this.note({ part, at });
    if (isTyping) {
      const cursor = Math.max(0, value.length - behind);
      field.setSelectionRange(cursor, cursor);
    }
    return !isTyping;
  }
  /** Where somebody has scrolled a long text. With the focus, the field shows that by itself. */
  rolled(target: EventTarget | null): Spot | undefined {
    const isSeen = target instanceof HTMLTextAreaElement && !target.matches(":focus");
    return isSeen ? this.twin.boxAt(target.parentElement) : undefined;
  }

  // --- those that a browser fills in

  /**
   * Whether it has filled in this one. Chrome does so as soon as the page is there, and shows what it knows, but tells no script about
   * that before somebody has pressed anything. So such a field shows by itself what stands in there.
   */
  isFilled(field: FieldElement): boolean {
    return field.matches((filled ??= CSS.supports("selector(:autofill)") ? FILLED[0] : FILLED[1]));
  }
  /** Something in a style sheet has begun to move. Says whether that's how it tells that a field is filled in, or isn't any more. */
  hears(name: string, field: FieldElement): boolean {
    const isIt = name === COMES || name === GOES;
    if (isIt) {
      // From here on, the sheet also says when it's over.
      field.toggleAttribute("data-filled", name === COMES);
    }
    return isIt;
  }

  // --- those that grow

  /** Whether this is one of them. */
  grows({ part, at }: Spot): boolean {
    return part.list.cells[at]?.upTo !== undefined;
  }
  /** Something else stands in this field now. */
  note(spot: Spot): void {
    if (this.grows(spot)) {
      this.written = [...this.written, spot];
    }
  }
  /** Whether one of them has another height by now. */
  hasGrown(): boolean {
    const { written } = this;
    this.written = [];
    const grown = written.filter(({ part, at }) => {
      const before = this.lines.get(this.elementAt(part, at));
      return part.isThere[at] && this.linesAt(part, at) !== before;
    });
    for (const { part } of grown) {
      // The engine keeps how high a row is until something in it has changed.
      part.changes += 1;
    }
    return grown.length > 0;
  }
  /** How many lines stand in a field that grows. */
  linesAt(part: Part, at: number): number {
    const field = this.elementAt(part, at);
    const lines = linesIn(field, (part.list.cells[at] as Cell).look);
    this.lines.set(field, lines);
    return lines;
  }
  /**
   * Gives the columns of all tables their widths, and then all fields their height, where a browser can't do that by itself, and
   * each hint letters that fit. With `isOther`, all letters look otherwise now, so nothing that was measured counts any more.
   */
  fit(isOther = false): void {
    const { twin } = this;
    if (isOther) {
      this.tables?.forget();
    }
    this.tables?.fit();
    this.fitHints();
    for (const field of canGrow() ? [] : twin.root.querySelectorAll("textarea")) {
      const { part, at = 0 } = twin.boxAt(field.parentElement) ?? {};
      const cell = part?.list.cells[at];
      if (cell?.upTo !== undefined && field.scrollHeight > 0) {
        linesIn(field, cell.look);
      }
    }
  }
  /** So many times as large as its field has them, the letters of its hint are. In a choice, it's whatever one reads there. */
  hintBy(field: HTMLElement): number {
    return Number(field.style.getPropertyValue(HINT) || 1);
  }
  /**
   * The hint of a field for one line can't go on in the next one, and neither can what is chosen in a list. So where somebody has larger
   * letters and it has no room any more, its own get smaller again, by whole pixels, but never smaller than in the drawing. The painter
   * reads that from the element, too.
   */
  private fitHints(): void {
    const { root, page } = this.twin;
    const { larger = 1 } = page.skin;
    const all = larger > 1 ? [...root.querySelectorAll<Entry>("input,textarea,select")] : [];
    if (all.length === 0) {
      return;
    }
    // First of all of them, or a browser would lay out the page once more for each.
    const fits = lying(this.twin, () => all.map((field) => this.fitOf(field, larger)));
    for (const [k, field] of all.entries()) {
      const by = fits[k] ?? 1;
      const now = by < 1 ? by.toFixed(4) : "";
      if (field.style.getPropertyValue(HINT) !== now) {
        field.style.setProperty(HINT, now);
      }
    }
  }
  /** So many times would its words fit into the line. One that is several lines high from the beginning has room for more. */
  private fitOf(field: Entry, larger: number): number {
    const { twin } = this;
    const { part, at = 0 } = twin.boxAt(field) ?? twin.boxAt(field.parentElement) ?? {};
    const cell = part?.list.cells[at];
    const wide = field.getBoundingClientRect().width / twin.zoom;
    if (!cell || wide === 0 || (cell.rolls !== undefined && cell.upTo === undefined)) {
      return 1;
    }
    const { padX, tail, words } = cell.look;
    const says = "placeholder" in field ? field.placeholder : field.selectedOptions[0]?.text;
    const by = Math.max((wide - padX * 2 - tail) / wideOf(says ?? "", words), 1 / larger);
    // Firefox rounds a part of a pixel in its own way, and then its words would end elsewhere than ours.
    return Math.floor(words.size * by + 0.01) / words.size;
  }
}
const FILLED = [":autofill", ":-webkit-autofill"] as const;
let filled: string | undefined;
/** So large are the letters of a hint, compared with those of its field. The style sheet asks for the same. */
const HINT = "--hint";
let pen: CanvasRenderingContext2D | null = null;
/** How wide a line of these words is, as a browser measures it. */
function wideOf(words: string, letters: Full["words"]): number {
  const { font, size, weight, track = 0, caps } = letters;
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) {
    return 0;
  }
  pen.font = `${weight} ${size}px ${font}`;
  return pen.measureText(caps ? words.toUpperCase() : words).width + track * words.length;
}
/** What a field should show. */
const valueOf = ({ list, given }: Part, at: number): string =>
  typedIn(list.cells[at] as Cell, given[at]);

let isAble: boolean | undefined;
/** Whether a field grows by itself here, because the style sheet says so. */
const canGrow = (): boolean => (isAble ??= CSS.supports("field-sizing", "content"));
/** In an older browser, the field also has the height for that many afterwards. Nobody sees anything of it in between. */
function linesIn(field: HTMLElement, look: Full): number {
  const { style } = field;
  if (!canGrow()) {
    // As high as one line, and without a bar, which would take room away from the words.
    [style.height, style.overflow] = ["", "hidden"];
  }
  const lines = Math.max(1, Math.round((field.scrollHeight - look.padY * 2) / look.words.line));
  if (!canGrow()) {
    [style.height, style.overflow] = [`${highWith(lines, look)}px`, ""];
  }
  return lines;
}
