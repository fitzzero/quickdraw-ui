// The fields of a page: what stands in them, and how high those get that grow with what somebody writes. Its tables belong to that,
// because their columns are as wide as what is in them. And so does whatever somebody chooses out of a list.
import { isSecret } from "#bones/takes";
import { isOn, type Part, typedIn } from "#engine/given";
import { choiceKit, sliderKit, tableKit } from "#engine/kits";
import { highWith } from "#engine/lines";
import { type Cell, hasCheck, isChoice } from "#engine/page";
import { COMES, GOES } from "#twin/colors";
import { type FieldElement, setCursor, unheard } from "#web/focus";
import { Hints, takenFor } from "#web/hints";
import type { Choices, sliders, Tables } from "#web/kits";
import type { Spot, Twin } from "#web/twin";

type Full = Cell["look"];

export class Fields {
  /** The one in which somebody is putting a word together out of several keys, as in Japanese. */
  composing: Element | undefined;
  /** One that shows what somebody typed. By the next picture, it's what the state says. */
  typed: Spot | undefined;
  /** Only in an app that has one somewhere. */
  readonly tables: Tables | undefined;
  readonly choices: Choices | undefined;
  readonly sliders = sliderKit().player as typeof sliders | undefined;
  /** What one reads in those for one line, while nobody types there. */
  readonly hints: Hints;
  private readonly twin: Twin;
  /** How many lines stood in each field that grows when the page was laid out last. */
  private readonly lines = new WeakMap<Element, number>();
  /** What the picture last saw for each tick or option. Checking one radio unchecks its siblings in the DOM before their turn. */
  private readonly checked = new WeakMap<HTMLInputElement, boolean>();
  /** Those in which something else stands since then. */
  private written: readonly Spot[] = [];
  constructor(twin: Twin) {
    [this.twin, this.hints] = [twin, new Hints(twin)];
    const [{ player: tables }, { player: choices }] = [tableKit(), choiceKit()];
    this.tables = tables ? new (tables as typeof Tables)(twin) : undefined;
    this.choices = choices ? new (choices as typeof Choices)(twin) : undefined;
  }

  /** The element that takes the typing. Some fields have it one step further in. */
  elementAt(part: Part, at: number): FieldElement {
    const element = this.twin.elementAt(part, at);
    const cell = part.list.cells[at] as Cell;
    if (this.choices?.isSeveralSearch(cell)) {
      return (element.firstElementChild?.lastElementChild ?? element) as FieldElement;
    }
    const isEnd = hasCheck(cell);
    return ((isEnd ? element.lastElementChild : element.firstElementChild) ??
      element) as FieldElement;
  }
  /**
   * A box has its element from here on. A password never stands in the HTML. So it comes here, unless somebody has typed one already, or a
   * browser has. And what there is to choose from can be too much for the beginning.
   */
  begin(part: Part, cell: Cell): void {
    const { at, box } = cell;
    if (isChoice(cell)) {
      this.choices?.begin({ part, at });
    }
    if (hasCheck(cell)) {
      const check = this.elementAt(part, at);
      if (check instanceof HTMLInputElement) {
        this.checked.set(check, isOn(cell, part.given[at]));
      }
    }
    if (cell.picks) {
      const field = this.elementAt(part, at) as HTMLInputElement;
      this.hints.picked.begin(field, cell.picks, this.twin.root.isConnected);
    }
    const value = isSecret(box.takes) ? valueOf(part, at) : "";
    if (value !== "" && this.elementAt(part, at).value === "") {
      this.elementAt(part, at).value = value;
    }
  }
  /** Somebody goes through a palette. Code hears with the next picture which color it is by then. */
  get hasColor(): boolean {
    return this.composing?.matches("[type=color]") === true;
  }
  /** Whether a field shows something else than what code gives, because somebody has just typed it. */
  isTyped({ part, at }: Spot): boolean {
    const cell = part.list.cells[at];
    if (cell && isChoice(cell)) {
      return false;
    }
    const field = this.elementAt(part, at);
    return field !== this.composing && field.value !== valueOf(part, at);
  }
  /** Brings what stands in a field, a choice or a slider in line with what code gives. Says whether the picture shows that. */
  write(spot: Spot): boolean {
    const cell = spot.part.list.cells[spot.at];
    if (!cell || cell.rows) {
      return false;
    }
    if (isChoice(cell)) {
      return this.choices?.write(spot) === true;
    }
    if (cell.slide) {
      return this.sliders?.write(this, spot) === true;
    }
    return hasCheck(cell) ? this.writeCheck(spot, cell) : this.writeField(spot);
  }
  private writeField({ part, at }: Spot): boolean {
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
      setCursor(field, Math.max(0, value.length - behind));
    }
    return !this.showsItself(field);
  }
  private writeCheck(
    { part, at }: Spot,
    cell: NonNullable<Spot["part"]["list"]["cells"][number]>,
  ): boolean {
    const box = this.elementAt(part, at);
    const now = isOn(cell, part.given[at]);
    if (!(box instanceof HTMLInputElement) || unheard.has(box)) {
      return false;
    }
    const was = this.checked.get(box);
    this.checked.set(box, now);
    if (box.checked === now && was === now) {
      return false;
    }
    box.checked = now;
    return was !== now;
  }
  /** Restores a tick or every radio in an open choice when code refuses a turn. */
  syncCheck(spot: Spot, target: Element): void {
    const home = this.twin.homeOf(spot.part);
    if (home && target instanceof HTMLInputElement && target.type === "radio") {
      for (const row of this.twin.rowsAt(home.part, home.at)) {
        this.write({ part: row, at: 0 });
      }
    } else {
      this.write(spot);
    }
  }
  /** Ticks and options that somebody turned before the script arrived. */
  earlyChecks(root: HTMLElement): readonly HTMLInputElement[] {
    if (!this.twin.isTaken) {
      return [];
    }
    return [...root.querySelectorAll<HTMLInputElement>("label>.e")].filter(
      (box) =>
        !box.disabled &&
        box.checked !== box.defaultChecked &&
        (box.type !== "radio" || box.checked),
    );
  }
  /** Where somebody has scrolled a long text. With the focus, the field shows that by itself. */
  rolled(target: EventTarget | null): Spot | undefined {
    const isSeen = target instanceof HTMLTextAreaElement && !target.matches(":focus");
    return isSeen ? this.twin.boxAt(target.parentElement) : undefined;
  }

  // --- those that a browser fills in

  /** Whether the browser itself shows what stands in this one: with the cursor in it, or because it has filled it in. */
  showsItself(field: FieldElement): boolean {
    const { picked } = this.hints;
    return picked.has(field)
      ? picked.showsItself(field)
      : field.matches(":focus") || this.isFilled(field);
  }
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
    const cell = part.list.cells[at];
    return Boolean(cell && (cell.upTo !== undefined || this.choices?.isSeveralSearch(cell)));
  }
  /** Rows have come or gone. So the columns of a table can be wider by now, and there can be new days. */
  look(longs: Parameters<Tables["look"]>[0]): void {
    this.tables?.look(longs);
    this.hints.fitNew();
  }
  /** All rows are there now, because all of them go onto paper. */
  fitAll(): void {
    this.tables?.fit(true, true);
    this.hints.fitNew();
  }
  /** Something else stands in this field now. */
  note(spot: Spot): void {
    const [field, { picked }] = [this.elementAt(spot.part, spot.at), this.hints];
    if (this.grows(spot)) {
      this.written = [...this.written, spot];
    } else if (picked.has(field)) {
      picked.anew.add(field);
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
    const cell = part.list.cells[at] as Cell;
    const field = this.elementAt(part, at);
    const several = this.choices?.severalHeight(part, at);
    const lines = several ?? linesIn(field, cell.look);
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
      this.hints.picked.forget();
    }
    this.tables?.fit();
    this.hints.fit();
    for (const field of canGrow() ? [] : twin.root.querySelectorAll("textarea")) {
      const { part, at = 0 } = twin.boxAt(field.parentElement) ?? {};
      const cell = part?.list.cells[at];
      if (cell?.upTo !== undefined && field.scrollHeight > 0) {
        linesIn(field, cell.look);
      }
    }
  }
}
const FILLED = [":autofill", ":-webkit-autofill"] as const;
let filled: string | undefined;
/** What a field should show. */
function valueOf({ list, given }: Part, at: number): string {
  const cell = list.cells[at] as Cell;
  const value = typedIn(cell, given[at]);
  return cell.picks ? takenFor(cell.picks, value) : value;
}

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
