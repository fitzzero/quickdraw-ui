// What somebody chooses out of a list. The browser's own element opens that in the way of its device, hears the keys, and shows at once
// what they have taken. From there, it's as with a field: code hears of it, and then one sees what code says. Only the word `choice`
// brings this along.
import { type Hands, type Part, rectOf, type Spot } from "#engine/given";
import { optionsIn } from "#engine/options";
import type { Cell } from "#engine/page";
import type { Shapes } from "#engine/shape";
import { type Color, SIGN } from "#skin/skin";
import { closed, type Listed, nowIn, wordsIn } from "#twin/choice";
import { hintIn } from "#twin/says";
import type { Pictures } from "#web/pictures";
import type { Twin } from "#web/twin";

/** What there is to choose from, and what stands of that in the element. `from` is what code gave for it. */
interface Written extends Listed {
  readonly all: readonly string[];
  readonly from: unknown;
}
/** With any of this, somebody may open a list. */
const COMES = ["pointerover", "pointerdown", "focus"] as const;
/** So long after a page or a row has come, one sees it. And so long, all that waits for that may take at once, in milliseconds. */
const [SOON, MOST] = [200, 4];

export class Choices {
  private readonly twin: Twin;
  private readonly known = new WeakMap<HTMLSelectElement, Written>();
  /** These only have what one sees while they are closed. */
  private readonly short = new Set<HTMLSelectElement>();
  constructor(twin: Twin) {
    this.twin = twin;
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
    const list = this.elementAt(spot);
    // As the first picture shows it. Once somebody has chosen something else, the element itself knows nothing of that any more.
    this.known.set(list, writtenIn(list));
    if (list.length <= optionsIn(spot.part.given[spot.at]).length) {
      if (this.short.size === 0) {
        setTimeout(() => this.bring(), SOON);
      }
      this.short.add(list);
      for (const name of COMES) {
        list.addEventListener(name, () => this.complete(list), { once: true });
      }
    }
  }
  /** A few lists at a time. So nobody who does something meanwhile has to wait for them. */
  private bring(): void {
    const from = performance.now();
    for (const list of this.short) {
      if (performance.now() - from > MOST) {
        setTimeout(() => this.bring(), MOST * 4);
        return;
      }
      this.complete(list);
    }
  }
  private complete(list: HTMLSelectElement): void {
    const spot = this.short.delete(list) && this.twin.boxAt(list.parentElement);
    if (spot) {
      this.write(spot);
    }
  }
  /**
   * Brings it in line with what code gives. Says whether one sees something else now than the last time. A list that somebody has open
   * would close if all of it were written anew. So of what stands in there, only what says something else changes.
   */
  write(spot: Spot): boolean {
    const [{ part, at }, list] = [spot, this.elementAt(spot)];
    const cell = part.list.cells[at] as Cell;
    const { options: from }: { readonly options?: unknown } = part.given[at] ?? {};
    const before = this.known.get(list) as Written;
    // Most apps give the same list again and again, and a page can have fifty rows with a hundred options in each.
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
  /**
   * Draws the words of the chosen one, or the hint in a color of its own, in one line that ends before the sign. There's no cursor in it, so
   * the browser never has to show them itself.
   */
  draw(
    [part, cell]: readonly [part: Part, cell: Cell],
    { ink, hint }: Readonly<Record<"ink" | "hint", Color>>,
    pictures: Pictures,
    shapes: Shapes,
  ): void {
    const list = this.elementAt({ part, at: cell.at });
    const { options, selectedIndex: now } = list;
    const { look, place } = cell;
    const { padX, tail, words: letters } = look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const top = y + (high - letters.line) / 2;
    const own = { ...letters, size: letters.size * this.twin.fields.hintBy(list) };
    const line = { words: options[now]?.text ?? "", letters: own, ink: now > 0 ? ink : hint };
    pictures.put(line, { x: x + padX, y: top, place, room: wide - padX * 2 - tail }, shapes);
    const middle = x + wide - padX - SIGN.wide / 2;
    const left = middle - pictures.wideOf(SIGN.says, letters) / 2;
    pictures.put({ words: SIGN.says, letters, ink }, { x: left, y: top, place }, shapes);
  }
  /**
   * What a list has to tell code, when somebody has chosen something there. What they have seen in it counts, so this is asked before
   * anything else can change it. And what isn't there any more by the time that code hears of it, nobody has chosen.
   */
  hear(list: EventTarget | null): ((given: Hands) => void) | undefined {
    const spot = list instanceof HTMLSelectElement && this.twin.boxAt(list.parentElement);
    if (!spot) {
      return undefined;
    }
    this.complete(list);
    const chosen = optionsIn(spot.part.given[spot.at])[list.selectedIndex - 1];
    return (given) => {
      if (chosen && optionsIn(given).some(({ id }) => id === chosen.id)) {
        given.onChoose?.(chosen.id as never);
      }
    };
  }
  /** Those in which somebody has chosen something before anybody listened, on a page that a build has written. */
  early(): readonly HTMLSelectElement[] {
    return [...this.twin.root.querySelectorAll("select")].filter(
      ({ options, selectedIndex }) => options[selectedIndex]?.defaultSelected === false,
    );
  }
}
/** What stands in a list to which nobody has written yet. What code gave for it, nobody knows any more. */
function writtenIn(list: HTMLSelectElement): Written {
  const words = [...list.options].map(({ text }) => text);
  return { all: words, words, now: list.selectedIndex, from: list };
}
