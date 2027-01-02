// What somebody chooses out of a list. The browser's own element opens that in the way of its device, hears the keys, and shows at once
// what they have taken. Searchable choices and look-styled desktop closed choices delegate their standing popup and chips to `ChoiceList`.
import {
  type Cell,
  type Hands,
  isCustomSelect,
  isSearchChoice,
  optionsIn,
  type Part,
  rectOf,
  type Spot,
} from "#engine/options";
import type { Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";
import { chipRoundOf, closed, type Listed, nowIn, wordsIn } from "#twin/choice";
import { hintIn } from "#twin/says";
import { lying } from "#web/angles";
import { type ChoiceHost, ChoiceList, type Stage } from "#web/choice-list";
import type { Pictures } from "#web/pictures";
import type { Twin } from "#web/twin";
import { Waiting } from "#web/waiting";

export type { ChoiceHost } from "#web/choice-list";

/** What there is to choose from, and what stands of that in the element. `from` is what code gave for it. */
interface Written extends Listed {
  readonly all: readonly string[];
  readonly from: unknown;
}

export class Choices {
  private readonly twin: Twin;
  private readonly known = new WeakMap<HTMLSelectElement, Written>();
  /** These only have what one sees while they are closed. */
  private readonly short = new Waiting<HTMLSelectElement>((list) => this.complete(list));
  readonly list: ChoiceList;
  constructor(twin: Twin) {
    this.twin = twin;
    this.list = new ChoiceList(twin);
  }

  isSeveralSearch(cell: Cell): boolean {
    return isSearchChoice(cell.box) && cell.box.several === true;
  }

  afterFollow(): void {
    this.list.afterFollow();
  }

  closeShielded(stage: Stage): void {
    this.list.closeShielded(stage);
  }

  severalHeight(part: Part, at: number): number | undefined {
    const cell = part.list.cells[at];
    if (!cell || !this.isSeveralSearch(cell)) {
      return undefined;
    }
    const box = this.twin.elementAt(part, at);
    return lying(this.twin, () => box.getBoundingClientRect().height / (this.twin.zoom || 1));
  }

  /** The element in which somebody chooses. The sign beside it is only for the eye. */
  elementAt({ part, at }: Spot): HTMLSelectElement {
    return this.twin.elementAt(part, at).firstElementChild as HTMLSelectElement;
  }
  /**
   * There is a new one. When most of its options are still missing, they come before somebody can open it. And they come by themselves
   * once the page is there, for whoever reads all that is on it.
   */
  begin(spot: Spot): void {
    if (this.list.begin(spot)) {
      return;
    }
    const list = this.elementAt(spot);
    // As the first picture shows it. Once somebody has chosen something else, the element itself knows nothing of that any more.
    this.known.set(list, writtenIn(list));
    if (list.length <= optionsIn(spot.part.given[spot.at]).length) {
      this.short.add(list);
    }
  }
  private complete(list: HTMLSelectElement): void {
    const spot = this.twin.boxAt(list.parentElement);
    if (spot) {
      this.write(spot);
    }
  }
  /**
   * Brings it in line with what code gives. Says whether one sees something else now than the last time. A list that somebody has open
   * would close if all of it were written anew. So of what stands in there, only what says something else changes.
   */
  write(spot: Spot): boolean {
    const { part, at } = spot;
    const cell = part.list.cells[at] as Cell;
    if (isSearchChoice(cell.box) || isCustomSelect(part, at)) {
      return this.list.write(spot);
    }
    const list = this.elementAt(spot);
    const { options: from }: { readonly options?: unknown } = part.given[at] ?? {};
    const before = this.known.get(list) as Written;
    const isSame = from === before.from && hintIn(part, cell) === before.all[0];
    const all = isSame ? before.all : wordsIn(part, cell);
    const whole = { words: all, now: nowIn(part, cell) };
    const { words, now } = this.short.has(list) ? closed(whole) : whole;
    if (words !== before.words) {
      for (const [k, says] of words.entries()) {
        const option = list.options[k] ?? list.appendChild(new Option("", `${k}`));
        if (says !== before.words[k]) {
          option.text = says;
        }
      }
      list.length = words.length;
    }
    if (list.selectedIndex !== now) {
      list.selectedIndex = now;
    }
    this.known.set(list, { all, words, now, from });
    return words[now] !== before.words[before.now] || now > 0 !== before.now > 0;
  }

  draw(
    [part, cell]: readonly [part: Part, cell: Cell],
    inks: Readonly<Record<"ink" | "hint", Color>>,
    pictures: Pictures,
    shapes: Shapes,
  ): void {
    if (isCustomSelect(part, cell.at)) {
      this.drawCustomButton(part, cell, inks, pictures, shapes);
      return;
    }
    if (isSearchChoice(cell.box)) {
      if (cell.box.several) {
        this.drawSeveral(part, cell, inks, pictures, shapes);
      } else {
        this.drawSingleSearch(part, cell, inks, pictures, shapes);
      }
      return;
    }
    const { ink, hint } = inks;
    const { padX, tail, words: letters } = cell.look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const list = this.elementAt({ part, at: cell.at });
    const { options, selectedIndex: now } = list;
    const own = { ...letters, size: letters.size * this.twin.fields.hints.by(list) };
    const line = { words: options[now]?.text ?? "", letters: own, ink: now > 0 ? ink : hint };
    const spot = { x: x + padX, y: y + (high - letters.line) / 2, place: cell.place };
    pictures.put(line, { ...spot, room: wide - padX * 2 - tail }, shapes);
  }

  private drawCustomButton(
    part: Part,
    cell: Cell,
    { ink, hint }: Readonly<Record<"ink" | "hint", Color>>,
    pictures: Pictures,
    shapes: Shapes,
  ): void {
    const button = this.twin.elementAt(part, cell.at).firstElementChild as HTMLElement | null;
    if (!button) {
      return;
    }
    const { padX, tail, words: letters } = cell.look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const isEmpty = button.hasAttribute("data-empty");
    const own = { ...letters, size: letters.size * this.twin.fields.hints.by(button) };
    pictures.put(
      { words: button.textContent ?? "", letters: own, ink: isEmpty ? hint : ink },
      {
        x: x + padX,
        y: y + (high - letters.line) / 2,
        place: cell.place,
        room: wide - padX * 2 - tail,
      },
      shapes,
    );
  }

  private drawSingleSearch(
    part: Part,
    cell: Cell,
    { ink, hint }: Readonly<Record<"ink" | "hint", Color>>,
    pictures: Pictures,
    shapes: Shapes,
  ): void {
    const input = this.twin.fields.elementAt(part, cell.at);
    if (this.twin.fields.showsItself(input)) {
      return;
    }
    const { padX, tail, words: letters } = cell.look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const isEmpty = input.value === "";
    const words = (isEmpty ? input.placeholder : input.value).replaceAll(/[\r\n]/g, "");
    const own = isEmpty
      ? { ...letters, size: letters.size * this.twin.fields.hints.by(input) }
      : letters;
    pictures.put(
      { words, letters: own, ink: isEmpty ? hint : ink },
      {
        x: x + padX,
        y: y + (high - letters.line) / 2,
        place: cell.place,
        room: wide - padX * 2 - tail,
      },
      shapes,
    );
  }

  private drawSeveral(
    part: Part,
    cell: Cell,
    { ink, hint }: Readonly<Record<"ink" | "hint", Color>>,
    pictures: Pictures,
    shapes: Shapes,
  ): void {
    const boxEl = this.twin.elementAt(part, cell.at);
    const input = this.twin.fields.elementAt(part, cell.at);
    const { look, place } = cell;
    const { words: letters } = look;
    const { x, y } = rectOf(part, cell.at);
    const zoom = this.twin.zoom || 1;
    const round = chipRoundOf(look);
    const mark = this.twin.page.skin.paper.mark;
    const cxSize = Math.round(letters.size * 0.8);
    const cxLetters = { ...letters, size: cxSize, line: cxSize };
    const cxWide = pictures.wideOf("✕", cxLetters);
    const showInput = !this.twin.fields.showsItself(input);
    const measured = lying(this.twin, () =>
      measureSeveralDom(boxEl, input, {
        x,
        y,
        zoom,
        line: letters.line,
        cxSize,
        cxWide,
        showInput,
      }),
    );
    for (const chip of measured.chips) {
      shapes.box(chip.rect, { place, fill: mark, round });
      pictures.put(
        { words: chip.label, letters, ink },
        {
          x: chip.csX,
          y: chip.rect.y + (chip.rect.high - letters.line) / 2,
          place,
          room: chip.csWide,
        },
        shapes,
      );
      pictures.put(
        { words: "✕", letters: cxLetters, ink },
        { x: chip.cxX, y: chip.cxY, place },
        shapes,
      );
    }
    if (measured.ci) {
      const isEmpty = input.value === "";
      const words = (isEmpty ? input.placeholder : input.value).replaceAll(/[\r\n]/g, "");
      if (words !== "") {
        pictures.put(
          { words, letters, ink: isEmpty ? hint : ink },
          { ...measured.ci, place },
          shapes,
        );
      }
    }
  }

  hear(list: EventTarget | null): ((given: Hands) => void) | undefined {
    const spot = list instanceof HTMLSelectElement && this.twin.boxAt(list.parentElement);
    if (!spot) {
      return undefined;
    }
    this.short.end(list);
    const chosen = optionsIn(spot.part.given[spot.at])[list.selectedIndex - 1];
    return (given) => {
      if (chosen && optionsIn(given).some(({ id }) => id === chosen.id)) {
        given.onChoose?.(chosen.id as never);
      }
    };
  }
  early(): readonly HTMLSelectElement[] {
    return [...this.twin.root.querySelectorAll("select")].filter(
      ({ options, selectedIndex }) => options[selectedIndex]?.defaultSelected === false,
    );
  }
  keepFocus(event: MouseEvent): boolean {
    return this.list.keepFocus(event);
  }
  pointerDown(target: EventTarget | null, host: ChoiceHost): void {
    this.list.pointerDown(target, host);
  }
  pointerUp(): void {
    this.list.pointerUp();
  }
  pointerMove(event: PointerEvent, host: ChoiceHost): void {
    this.list.pointerMove(event, host);
  }
  click(event: MouseEvent, host: ChoiceHost): boolean {
    return this.list.click(event, host);
  }
  input(target: EventTarget | null, host: ChoiceHost): boolean {
    return this.list.input(target, host);
  }
  key(target: EventTarget | null, event: KeyboardEvent, host: ChoiceHost): boolean {
    return this.list.key(target, event, host);
  }
  focus(
    target: EventTarget | null,
    isIn: boolean,
    related: EventTarget | null | undefined,
    host: ChoiceHost,
  ): void {
    this.list.focus(target, isIn, related, host);
  }
}

interface MeasureSpec {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  readonly line: number;
  readonly cxSize: number;
  readonly cxWide: number;
  readonly showInput: boolean;
}
function measureSeveralDom(boxEl: HTMLElement, input: HTMLElement, spec: MeasureSpec) {
  const { x, y, zoom, line, cxSize, cxWide, showInput } = spec;
  const base = boxEl.getBoundingClientRect();
  const chips = [...boxEl.querySelectorAll<HTMLElement>("span.c")].map((chip) => {
    const cRect = chip.getBoundingClientRect();
    const cs = chip.querySelector<HTMLElement>(".cs");
    const cx = chip.querySelector<HTMLElement>(".cx");
    const csRect = cs?.getBoundingClientRect();
    const cxRect = cx?.getBoundingClientRect();
    return {
      rect: {
        x: x + (cRect.left - base.left) / zoom,
        y: y + (cRect.top - base.top) / zoom,
        wide: cRect.width / zoom,
        high: cRect.height / zoom,
      },
      label: cs?.textContent ?? "",
      csX: csRect ? x + (csRect.left - base.left) / zoom : x,
      csWide: csRect ? csRect.width / zoom : 0,
      cxX: cxRect ? x + (cxRect.left - base.left) / zoom + (cxRect.width / zoom - cxWide) / 2 : x,
      cxY: cxRect ? y + (cxRect.top - base.top) / zoom + (cxRect.height / zoom - cxSize) / 2 : y,
    };
  });
  const ciRect = showInput ? input.getBoundingClientRect() : undefined;
  const ci = ciRect && {
    x: x + (ciRect.left - base.left) / zoom,
    y: y + (ciRect.top - base.top) / zoom + (ciRect.height / zoom - line) / 2,
    room: ciRect.width / zoom,
  };
  return { chips, ci };
}

function writtenIn(list: HTMLSelectElement): Written {
  const words = [...list.options].map(({ text }) => text);
  return { all: words, words, now: list.selectedIndex, from: list };
}
